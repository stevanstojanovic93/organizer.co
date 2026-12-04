import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { randomUUID } from '@/lib/random-uuid';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Enums, Tables } from '@organizer/schemas';
import { attachmentPath, chatAttachmentBucket, type ChatAttachment } from '@/lib/chat-attachments';
import { fetchChatLinkPreview } from '@/lib/chat-links';
import { profileSummaries } from '@/lib/org';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export type ConversationKind = Enums<'conversation_kind'>;

export interface ChatMessage extends Tables<'messages'> {
  authorName: string;
  authorAvatarPath: string | null;
  hiddenForMe: boolean;
}

async function ok<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}

async function acknowledgeDelivery(messageIds: string[]) {
  if (messageIds.length) {
    await supabase.rpc('acknowledge_chat_delivery', { p_messages: messageIds });
  }
}

const conversationPageSize = 40;

/** The signed-in user's chats across organizations, most recent first. */
export function useMyConversations() {
  const { session } = useAuth();
  const me = session?.user.id;
  const qc = useQueryClient();

  useFocusEffect(useCallback(() => {
    if (me) void qc.invalidateQueries({ queryKey: ['my-conversations', me] });
  }, [me, qc]));

  return useInfiniteQuery({
    queryKey: ['my-conversations', me],
    enabled: !!me,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const conversations = await ok(supabase
        .from('conversations')
        .select('id, kind, subject_id, last_message_at, messages(id, body, deleted_at), conversation_members!inner(last_read_at, dismissed_through)')
        .eq('conversation_members.user_id', me!)
        .order('last_message_at', { ascending: false, nullsFirst: false })
        .order('id', { ascending: false })
        .order('created_at', { referencedTable: 'messages', ascending: false })
        .order('id', { referencedTable: 'messages', ascending: false })
        .limit(1, { referencedTable: 'messages' })
        .range(pageParam, pageParam + conversationPageSize - 1));

      const rows = conversations ?? [];
      const groupIds = rows.filter(({ kind }) => kind === 'tribe').map(({ subject_id }) => subject_id);
      const activityIds = rows.filter(({ kind }) => kind === 'activity').map(({ subject_id }) => subject_id);
      const orgIds = rows.filter(({ kind }) => kind === 'organization').map(({ subject_id }) => subject_id);
      const directIds = rows.filter(({ kind }) => kind === 'studio_direct').map(({ subject_id }) => subject_id);
      const [groups, activities, direct, orgs] = await Promise.all([
        groupIds.length ? ok(supabase.from('tribes').select('id, name, cover_path').in('id', groupIds)) : [],
        activityIds.length ? ok(supabase.from('activities').select('id, title, cover_path').in('id', activityIds)) : [],
        directIds.length ? ok(supabase.rpc('studio_chat_subjects', { p_threads: directIds })) : [],
        orgIds.length ? ok(supabase.from('organizations').select('id, name, slug, logo_path').in('id', orgIds)) : [],
      ]);
      const orgSubjects = new Map((orgs ?? []).map(({ id, name, logo_path }) => [id, { title: name, coverPath: logo_path, avatarPath: null }]));
      const groupSubjects = new Map((groups ?? []).map(({ id, name, cover_path }) => [id, { title: name, coverPath: cover_path, avatarPath: null }]));
      const activitySubjects = new Map((activities ?? []).map(({ id, title, cover_path }) => [id, { title, coverPath: cover_path, avatarPath: null }]));

      const directSubjects = new Map((direct ?? []).map(({ id, title, avatar_path, logo_path }) => [id, { title, coverPath: logo_path, avatarPath: avatar_path }]));
      const items = rows.flatMap((row) => {
        const subject = ({ tribe: groupSubjects, activity: activitySubjects, organization: orgSubjects, studio_direct: directSubjects }[row.kind]).get(row.subject_id);
        if (!subject?.title) return [];
        const lastReadAt = row.conversation_members[0]?.last_read_at;
        const lastMessageAt = row.last_message_at;
        const dismissedThrough = row.conversation_members[0]?.dismissed_through;
        if (dismissedThrough === (lastMessageAt ?? '-infinity')) return [];
        return [{
          id: row.id,
          kind: row.kind,
          subjectId: row.subject_id,
          studioChannel: row.kind === 'organization' && (orgs ?? []).some((org) => org.id === row.subject_id && org.slug === 'slawka'),
          ...subject,
          lastMessage: row.messages[0],
          lastMessageAt,
          unread: !!lastMessageAt && (!lastReadAt || Date.parse(lastMessageAt) > Date.parse(lastReadAt)),
        }];
      });
      await acknowledgeDelivery(items.flatMap(({ lastMessage }) => lastMessage ? [lastMessage.id] : []));
      return { items, nextOffset: rows.length === conversationPageSize ? pageParam + conversationPageSize : undefined };
    },
    getNextPageParam: (page) => page.nextOffset,
  });
}

export function useDismissConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (targets: { id: string; through: string | null }[]) => {
      for (const { id, through } of targets) {
        await ok(supabase.rpc('dismiss_conversation', { p_conversation: id, p_through: through }));
      }
    },
    onSettled: () => Promise.all([
      qc.invalidateQueries({ queryKey: ['my-conversations'] }),
      qc.invalidateQueries({ queryKey: ['notifications'] }),
    ]),
  });
}

export function useMarkConversationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (targets: { id: string; messageId: string }[]) => {
      for (const { id, messageId } of targets) {
        const view = randomUUID();
        await ok(supabase.rpc('set_chat_view', {
          p_conversation: id,
          p_view: view,
          p_viewing: true,
          p_message: messageId,
        }));
        await ok(supabase.rpc('set_chat_view', { p_conversation: id, p_view: view, p_viewing: false }));
      }
    },
    onSettled: () => Promise.all([
      qc.invalidateQueries({ queryKey: ['my-conversations'] }),
      qc.invalidateQueries({ queryKey: ['notifications'] }),
    ]),
  });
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

export function useChatSubject(kind: ConversationKind, id: string | undefined) {
  return useQuery({
    queryKey: ['chat-subject', kind, id],
    enabled: !!id,
    staleTime: 30_000,
    queryFn: async () => {
      if (!id) return null;
      if (kind === 'studio_direct') {
        const rows = await ok(supabase.rpc('studio_chat_subjects', { p_threads: [id] }));
        const row = rows?.[0];
        return row ? { title: row.title, coverPath: row.logo_path, avatarPath: row.avatar_path, groupName: undefined } : null;
      }
      if (kind === 'organization') {
        const row = await ok(supabase.from('organizations').select('name, logo_path').eq('id', id).maybeSingle());
        return row ? { title: row.name, coverPath: row.logo_path, avatarPath: null, groupName: undefined } : null;
      }
      if (kind === 'tribe') {
        const row = await ok(supabase.from('tribes').select('name, cover_path').eq('id', id).maybeSingle());
        return row ? { title: row.name, coverPath: row.cover_path, avatarPath: null, groupName: undefined } : null;
      }
      const row = await ok(supabase.from('activities').select('title, cover_path, tribes(name)').eq('id', id).maybeSingle());
      return row ? { title: row.title, coverPath: row.cover_path, avatarPath: null, groupName: row.tribes?.name } : null;
    },
  });
}

/** The latest 200 messages, oldest first, kept live with Realtime. */
export function useMessages(conversationId: string | undefined) {
  const qc = useQueryClient();
  const { session } = useAuth();
  const key = ['messages', conversationId, session?.user.id];

  useFocusEffect(useCallback(() => {
    if (!conversationId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let messagesChanged = false;
    let receiptsChanged = false;
    const refresh = (messages: boolean, receipts: boolean) => {
      messagesChanged ||= messages;
      receiptsChanged ||= receipts;
      if (timer !== undefined) return;
      timer = setTimeout(() => {
        timer = undefined;
        if (messagesChanged) void qc.invalidateQueries({ queryKey: ['messages', conversationId] });
        if (receiptsChanged) void qc.invalidateQueries({ queryKey: ['chat-read-receipts', conversationId] });
        messagesChanged = false;
        receiptsChanged = false;
      }, 120);
    };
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
        () => refresh(true, false),
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'conversation_members', filter: `conversation_id=eq.${conversationId}` },
        () => refresh(false, true),
      )
      .subscribe((status) => {
        if (status !== 'SUBSCRIBED') return;
        refresh(true, true);
      });
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [conversationId, qc]));

  return useQuery({
    queryKey: key,
    enabled: !!conversationId,
    queryFn: async (): Promise<ChatMessage[]> => {
      const rows =
        (await ok(
          supabase.from('messages').select('*, hidden_deleted_messages(user_id)').eq('conversation_id', conversationId!)
            .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(200),
        )) ?? [];
      const latest = rows[0];
      const authorIds = [...new Set(rows.map((row) => row.author_id))].sort();
      const profiles = await qc.fetchQuery({
        queryKey: ['chat-author-profiles', session?.user.id, authorIds],
        staleTime: 60_000,
        queryFn: () => profileSummaries(authorIds),
      });
      if (latest) void acknowledgeDelivery([latest.id]).catch(() => {
        // A delivery receipt can be retried on the next message fetch.
      });
      return rows.reverse().map(({ hidden_deleted_messages: hidden, ...message }) => ({
        ...message,
        authorName: profiles.get(message.author_id)?.display_name ?? '?',
        authorAvatarPath: profiles.get(message.author_id)?.avatar_path ?? null,
        hiddenForMe: hidden.length > 0,
      }));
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
      const members = supabase.from('conversation_members');
      const [read, delivered] = await Promise.all([
        ok(members.select('last_read_at').eq('conversation_id', conversationId!).neq('user_id', me!)
          .not('last_read_at', 'is', null).order('last_read_at', { ascending: false }).limit(1).maybeSingle()),
        ok(members.select('last_delivered_at').eq('conversation_id', conversationId!).neq('user_id', me!)
          .not('last_delivered_at', 'is', null).order('last_delivered_at', { ascending: false }).limit(1).maybeSingle()),
      ]);
      return { read: read?.last_read_at ?? null, delivered: delivered?.last_delivered_at ?? null };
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

function useChatMutation<TVars>(conversationId: string | undefined, fn: (vars: TVars) => Promise<unknown>, scope?: { id: string }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    scope,
    onSettled: () => Promise.all([
      qc.invalidateQueries({ queryKey: ['messages', conversationId] }),
      qc.invalidateQueries({ queryKey: ['my-conversations'] }),
    ]),
  });
}

export function useSendMessage(conversationId: string | undefined) {
  const { session } = useAuth();
  return useChatMutation(conversationId, async ({ id, body, replyTo, attachment }: {
    id: string;
    body: string;
    replyTo?: string;
    attachment?: ChatAttachment | null;
  }) => {
    const authorId = session!.user.id;
    const path = attachmentPath(authorId, conversationId!, id);
    const bucket = supabase.storage.from(chatAttachmentBucket);
    const messageBody = body.trim() || attachment?.name || '';
    if (attachment) {
      await ok(bucket.upload(path, attachment.bytes, { contentType: attachment.type, cacheControl: '0' }));
    }
    const { error } = await supabase.from('messages').insert({
      id,
      conversation_id: conversationId!,
      author_id: authorId,
      body: messageBody,
      reply_to_id: replyTo ?? null,
      attachment_name: attachment?.name ?? null,
      attachment_type: attachment?.type ?? null,
    });
    if (error) {
      if (!attachment) throw error;
      const existing = await supabase.from('messages').select('id').eq('id', id).maybeSingle();
      if (!existing.data) {
        if (!existing.error) await bucket.remove([path]);
        throw error;
      }
    }

    // A preview may arrive after the message, but must never replace an edited preview.
    void fetchChatLinkPreview(body).then(async (preview) => {
      if (!preview) return;
      await supabase.from('messages').update({ link_preview: preview })
        .eq('id', id).eq('author_id', authorId).eq('body', messageBody)
        .is('deleted_at', null).is('edited_at', null).is('link_preview', null);
    }).catch(() => {
      // The message is already published. Preview enrichment is optional.
    });
  }, { id: `chat-send-${session?.user.id}-${conversationId}` });
}

export const useEditMessage = (conversationId: string | undefined) =>
  useChatMutation(conversationId, async ({ id, body }: { id: string; body: string }) => {
    const linkPreview = await fetchChatLinkPreview(body);
    return ok(supabase.from('messages').update({
      body: body.trim(),
      link_preview: linkPreview,
      edited_at: new Date().toISOString(),
    }).eq('id', id));
  });

export const useDeleteMessage = (conversationId: string | undefined) =>
  useChatMutation(conversationId, (id: string) => ok(supabase.rpc('delete_message', { p_message: id })));

export function useHideDeletedMessage(conversationId: string | undefined) {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (messageId: string) => ok(supabase.from('hidden_deleted_messages').upsert(
      { message_id: messageId, user_id: session!.user.id },
      { onConflict: 'user_id,message_id', ignoreDuplicates: true },
    )),
    onSettled: () => qc.invalidateQueries({ queryKey: ['messages', conversationId] }),
  });
}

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
