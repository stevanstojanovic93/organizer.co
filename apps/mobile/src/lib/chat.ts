import { useEffect } from 'react';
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

  useEffect(() => {
    if (!conversationId) return;
    const channel = supabase
      .channel(`messages:${conversationId}`)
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
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversationId, qc]);

  return useQuery({
    queryKey: key,
    enabled: !!conversationId,
    queryFn: async (): Promise<ChatMessage[]> => {
      const rows =
        (await ok(
          supabase.from('messages').select('*').eq('conversation_id', conversationId!).order('created_at', { ascending: false }).limit(200),
        )) ?? [];
      const names = await profileNames(rows.map((r) => r.author_id));
      return rows.reverse().map((r) => ({ ...r, authorName: names.get(r.author_id) ?? '?' }));
    },
  });
}

export function useMarkRead(conversationId: string | undefined) {
  const { session } = useAuth();
  useEffect(() => {
    if (!conversationId || !session) return;
    void supabase
      .from('conversation_members')
      .update({ last_read_at: new Date().toISOString() })
      .eq('conversation_id', conversationId)
      .eq('user_id', session.user.id);
  }, [conversationId, session]);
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
