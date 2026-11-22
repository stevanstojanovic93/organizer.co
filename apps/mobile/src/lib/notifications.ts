import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Tables } from '@organizer/schemas';
import { notificationChat, type NotificationChat } from '@/lib/notification-groups';
import { useNotificationSound } from '@/lib/notification-sound';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export type Notification = Tables<'notifications'>;
export type NotificationSelection = { id: string; through: string } | { chat: NotificationChat; through: string };

async function unreadNotifications(userId: string) {
  const rows: Notification[] = [];
  const pageSize = 100;
  let cursor: string | undefined;
  do {
    let query = supabase.from('notifications').select('*')
      .eq('user_id', userId).is('read_at', null)
      .order('id', { ascending: false }).limit(pageSize);
    if (cursor) query = query.lt('id', cursor);
    const { data, error } = await query;
    if (error) throw error;
    rows.push(...data);
    cursor = data.length === pageSize ? data[data.length - 1]?.id : undefined;
  } while (cursor);
  return rows;
}

/**
 * Keeps the notification list live. Call once, in the signed-in layout: Supabase returns the
 * same channel for the same topic, so subscribing from several components fails.
 */
export function useNotificationsRealtime(onChatMessage: (notification: Notification) => void) {
  const { session } = useAuth();
  const me = session?.user.id;
  const qc = useQueryClient();
  const playSound = useNotificationSound();
  useEffect(() => {
    if (!me) return;
    const channel = supabase
      .channel(`notifications:${me}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${me}` }, (event) => {
        void qc.invalidateQueries({ queryKey: ['notifications', me] });
        if (event.eventType === 'INSERT' && event.new.read_at === null) playSound();
        // A grouped join uses the same row and marks it unread again for each new arrival.
        if (event.eventType === 'UPDATE' && event.new.read_at === null &&
          membershipNotification(event.new as Notification)) {
          playSound();
        }
        if (event.eventType === 'INSERT' && event.new.type === 'chat_message') {
          void qc.invalidateQueries({ queryKey: ['my-conversations', me] });
          if (AppState.currentState === 'active') onChatMessage(event.new as Notification);
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void qc.invalidateQueries({ queryKey: ['notifications', me] });
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [me, qc, onChatMessage, playSound]);
}

/** The user's latest notifications. */
export function useNotifications() {
  const { session } = useAuth();
  const me = session?.user.id;
  return useQuery({
    queryKey: ['notifications', me],
    enabled: !!me,
    queryFn: async () => {
      const [recent, unread] = await Promise.all([
        supabase.from('notifications').select('*').eq('user_id', me!)
          .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(100),
        unreadNotifications(me!),
      ]);
      if (recent.error) throw recent.error;
      return [...new Map([...unread, ...recent.data].map((row) => [row.id, row])).values()]
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id));
    },
  });
}

export function useUnreadCount() {
  const { data } = useNotifications();
  return data?.filter((n) => !n.read_at).length ?? 0;
}

export function useMarkNotificationsRead() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (targets: NotificationSelection[]) => {
      const readAt = new Date().toISOString();
      for (let offset = 0; offset < targets.length; offset += 10) {
        const results = await Promise.all(targets.slice(offset, offset + 10).map(async (target) => {
          let query = supabase.from('notifications').update({ read_at: readAt })
            .eq('user_id', session!.user.id).is('read_at', null).lte('created_at', target.through);
          if ('id' in target) {
            query = query.eq('id', target.id);
          } else {
            query = query.eq('type', 'chat_message')
              .contains('payload', { kind: target.chat.kind, subject_id: target.chat.subjectId });
          }
          return await query;
        }));
        const failure = results.find(({ error }) => error);
        if (failure) throw failure.error;
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
}

export function useDeleteNotification() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (targets: NotificationSelection[]) => {
      for (let offset = 0; offset < targets.length; offset += 10) {
        const results = await Promise.all(targets.slice(offset, offset + 10).map(async (target) => {
          let query = supabase.from('notifications').delete().eq('user_id', session!.user.id)
            .lte('created_at', target.through);
          if ('id' in target) {
            query = query.eq('id', target.id);
          } else {
            query = query.eq('type', 'chat_message')
              .contains('payload', { kind: target.chat.kind, subject_id: target.chat.subjectId });
          }
          return await query;
        }));
        const failure = results.find(({ error }) => error);
        if (failure) throw failure.error;
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
}

/** Where a notification leads in the app. */
export function notificationTarget(n: Notification): { pathname: string; params: Record<string, string> } | null {
  const payload = (n.payload ?? {}) as Record<string, unknown>;
  if (typeof payload.report_id === 'string' && n.organization_id) {
    return { pathname: '/(app)/moderation', params: { organizationId: n.organization_id } };
  }
  const chat = notificationChat(n);
  if (chat) return { pathname: '/(app)/chat/[kind]/[id]', params: { kind: chat.kind, id: chat.subjectId } };
  if (typeof payload.activity_id === 'string')
    return {
      pathname: '/(app)/activities/[id]',
      params: { id: payload.activity_id },
    };
  if (typeof payload.tribe_id === 'string') return { pathname: '/(app)/tribes/[id]', params: { id: payload.tribe_id } };
  return null;
}

export function notificationSubject(n: Notification): string | null {
  const payload = (n.payload ?? {}) as Record<string, unknown>;
  if (n.type === 'chat_message' && typeof payload.conversation_name === 'string') return payload.conversation_name;
  if (n.type === 'tribe_activity_published' && typeof payload.activity_title === 'string') return payload.activity_title;
  return null;
}

export function membershipNotification(n: Notification) {
  const payload = (n.payload ?? {}) as Record<string, unknown>;
  if (typeof payload.membership_subject_id !== 'string' || typeof payload.subject_name !== 'string') return null;
  const actors = payload.actors && typeof payload.actors === 'object' ? Object.values(payload.actors) : [];
  return {
    subjectName: payload.subject_name,
    names: actors.filter((name): name is string => typeof name === 'string'),
  };
}
