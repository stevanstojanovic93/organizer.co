import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Tables } from '@organizer/schemas';
import { profileNames } from '@/lib/org';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export type ConversationKind = 'tribe' | 'activity';

export interface ChatMessage extends Tables<'messages'> {
  authorName: string;
}

async function ok<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}

/** The conversation of a tribe or activity, if the user is a member of it. */
export function useConversation(kind: ConversationKind, subjectId: string | undefined) {
  return useQuery({
    queryKey: ['conversation', kind, subjectId],
    enabled: !!subjectId,
    queryFn: () =>
      ok(supabase.from('conversations').select('id, organization_id').eq('kind', kind).eq('subject_id', subjectId!).maybeSingle()),
  });
}

/** The latest 200 messages, oldest first, kept live with Realtime. */
export function useMessages(conversationId: string | undefined) {
  const qc = useQueryClient();
  const key = ['messages', conversationId];

  useFocusEffect(useCallback(() => {
    if (!conversationId) return;
    const channel = supabase
      .channel(`messages:${conversationId}:${randomUUID()}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        () => {
          void qc.invalidateQueries({ queryKey: ['messages', conversationId] });
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'conversation_members', filter: `conversation_id=eq.${conversationId}` },
        () => void qc.invalidateQueries({ queryKey: ['chat-read-receipts', conversationId] }),
      )
      .subscribe((status) => {
        if (status !== 'SUBSCRIBED') return;
        void qc.invalidateQueries({ queryKey: ['messages', conversationId] });
        void qc.invalidateQueries({ queryKey: ['chat-read-receipts', conversationId] });
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversationId, qc]));

  return useQuery({
    queryKey: key,
    enabled: !!conversationId,
    queryFn: async (): Promise<ChatMessage[]> => {
      const rows =
        (await ok(
          supabase.from('messages').select('*').eq('conversation_id', conversationId!)
            .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(200),
        )) ?? [];
      const names = await profileNames(rows.map((r) => r.author_id));
      return rows.reverse().map((r) => ({ ...r, authorName: names.get(r.author_id) ?? '?' }));
    },
  });
}

export function useReadReceipts(conversationId: string | undefined) {
  const { session } = useAuth();
  const me = session?.user.id;
  return useQuery({
    queryKey: ['chat-read-receipts', conversationId, me],
    enabled: !!conversationId && !!me,
    queryFn: async () => {
      const latest = await ok(supabase.from('conversation_members')
        .select('last_read_at')
        .eq('conversation_id', conversationId!)
        .neq('user_id', me!)
        .not('last_read_at', 'is', null)
        .order('last_read_at', { ascending: false })
        .limit(1)
        .maybeSingle());
      return latest?.last_read_at ?? null;
    },
  });
}

export function useChatView(conversationId: string | undefined, latestMessageId: string | undefined) {
  const qc = useQueryClient();
  const [viewId] = useState(randomUUID);
  const [focused, setFocused] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const latestMessage = useRef<string | undefined>(undefined);
  const queue = useRef(Promise.resolve());
  const viewing = focused && foreground;

  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => listener.remove();
  }, []);

  const recordView = useCallback((open: boolean, messageId?: string) => {
    if (!conversationId) return;
    // Keep a late heartbeat from reopening the view after the close request.
    queue.current = queue.current.then(async () => {
      const { error } = await supabase.rpc('set_chat_view', {
        p_conversation: conversationId,
        p_view: viewId,
        p_viewing: open,
        p_message: messageId,
      });
      if (messageId && !error) void qc.invalidateQueries({ queryKey: ['notifications'] });
    }).catch(() => undefined);
  }, [conversationId, viewId, qc]);

  useEffect(() => {
    latestMessage.current = latestMessageId;
    if (viewing) recordView(true, latestMessageId);
  }, [latestMessageId, recordView, viewing]);

  useEffect(() => {
    if (!conversationId || !viewing) return;
    const heartbeat = setInterval(() => recordView(true, latestMessage.current), 25_000);
    return () => {
      clearInterval(heartbeat);
      recordView(false);
    };
  }, [conversationId, recordView, viewing]);
}

function useChatMutation<TVars>(conversationId: string | undefined, fn: (vars: TVars) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => qc.invalidateQueries({ queryKey: ['messages', conversationId] }),
  });
}

export function useSendMessage(conversationId: string | undefined) {
  const { session } = useAuth();
  return useChatMutation(conversationId, ({ body, replyTo }: { body: string; replyTo?: string }) =>
    ok(
      supabase.from('messages').insert({
        conversation_id: conversationId!,
        author_id: session!.user.id,
        body: body.trim(),
        reply_to_id: replyTo ?? null,
        // Overwritten from the conversation by a trigger.
        organization_id: '00000000-0000-0000-0000-000000000000',
      }),
    ),
  );
}

export const useEditMessage = (conversationId: string | undefined) =>
  useChatMutation(conversationId, ({ id, body }: { id: string; body: string }) =>
    ok(supabase.from('messages').update({ body: body.trim(), edited_at: new Date().toISOString() }).eq('id', id)),
  );

export const useDeleteMessage = (conversationId: string | undefined) =>
  useChatMutation(conversationId, (id: string) => ok(supabase.rpc('delete_message', { p_message: id })));

export function useReportMessage() {
  const { session } = useAuth();
  return useMutation({
    mutationFn: ({ message, reason }: { message: ChatMessage; reason: string }) =>
      ok(
        supabase.from('message_reports').insert({
          message_id: message.id,
          organization_id: message.organization_id,
          reporter_id: session!.user.id,
          reason: reason.trim(),
        }),
      ),
  });
}
