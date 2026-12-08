import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Tables } from '@organizer/schemas';
import { useNotificationSound } from '@/lib/notification-sound';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export type Notification = Tables<'notifications'>;
export type NotificationSelection = { id: string; through: string };

async function unreadNotifications(userId: string) {
  const rows: Notification[] = [];
  const pageSize = 100;
  let cursor: string | undefined;
  do {
    let query = supabase.from('notifications').select('*')
      .eq('user_id', userId).neq('type', 'chat_message').is('read_at', null)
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
export function useNotificationsRealtime() {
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
        if (event.eventType === 'INSERT' && event.new.type === 'chat_message') {
          void qc.invalidateQueries({ queryKey: ['my-conversations', me] });
          return;
        }
        if (event.eventType === 'INSERT' && ['organization_membership_approved', 'organization_ownership_transferred', 'organization_invitation_joined'].includes(event.new.type)) {
          void qc.invalidateQueries({ queryKey: ['memberships', me] });
          void qc.invalidateQueries({ queryKey: ['organizations'] });
          void qc.invalidateQueries({ queryKey: ['my-conversations', me] });
        }
        if (event.eventType === 'INSERT' && event.new.read_at === null) playSound();
        // A grouped join uses the same row and marks it unread again for each new arrival.
        if (event.eventType === 'UPDATE' && event.new.read_at === null &&
          membershipNotification(event.new as Notification)) {
          playSound();
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void qc.invalidateQueries({ queryKey: ['notifications', me] });
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [me, qc, playSound]);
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
        supabase.from('notifications').select('*').eq('user_id', me!).neq('type', 'chat_message')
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

export function useUnreadChatCount() {
  const { session } = useAuth();
  const me = session?.user.id;
  const { data } = useQuery({
    queryKey: ['notifications', me, 'chat-unread'],
    enabled: !!me,
    queryFn: async () => {
      const { count, error } = await supabase.from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', me!).eq('type', 'chat_message').is('read_at', null);
      if (error) throw error;
      return count ?? 0;
    },
  });
  return data ?? 0;
}

export function useMarkNotificationsRead() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (targets: NotificationSelection[]) => {
      const readAt = new Date().toISOString();
      for (let offset = 0; offset < targets.length; offset += 10) {
        const results = await Promise.all(targets.slice(offset, offset + 10).map(async (target) => {
          const query = supabase.from('notifications').update({ read_at: readAt })
            .eq('user_id', session!.user.id).is('read_at', null).lte('created_at', target.through);
          return await query.eq('id', target.id).neq('type', 'chat_message');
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
          const query = supabase.from('notifications').delete().eq('user_id', session!.user.id)
            .lte('created_at', target.through);
          return await query.eq('id', target.id).neq('type', 'chat_message');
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
  if (n.type === 'organization_invitation' && typeof payload.invite_token === 'string') return { pathname: '/(app)/invite/[token]', params: { token: payload.invite_token } };
  if (n.type === 'studio_training_booked') return { pathname: '/(app)', params: {} };
  if (n.type === 'studio_repeat_schedule' && typeof payload.studio_org === 'string' && typeof payload.repeat_package === 'string') {
    return { pathname: '/(app)/studio', params: { org: payload.studio_org, repeatPackage: payload.repeat_package } };
  }
  if (typeof payload.studio_org === 'string') return { pathname: '/(app)/studio', params: { org: payload.studio_org } };
  if (typeof payload.report_id === 'string' && n.organization_id) {
    return { pathname: '/(app)/moderation', params: { organizationId: n.organization_id } };
  }
  if (typeof payload.activity_id === 'string')
    return {
      pathname: '/(app)/activities/[id]',
      params: { id: payload.activity_id },
    };
  if (typeof payload.tribe_id === 'string') return { pathname: '/(app)/tribes/[id]', params: { id: payload.tribe_id } };
  if (typeof payload.organization_id === 'string') return { pathname: '/(app)/organizations/[id]', params: { id: payload.organization_id } };
  return null;
}

export function notificationCoverSubject(n: Notification) {
  const payload = (n.payload ?? {}) as Record<string, unknown>;
  const activityId = payload.activity_id;
  const tribeId = payload.tribe_id;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (typeof activityId === 'string' && uuid.test(activityId)) return { kind: 'activity' as const, id: activityId };
  if (typeof tribeId === 'string' && uuid.test(tribeId)) return { kind: 'tribe' as const, id: tribeId };
  return null;
}

export function useNotificationCovers(notifications: Notification[]) {
  const { session } = useAuth();
  const subjects = notifications.map(notificationCoverSubject);
  const activityIds = [...new Set(subjects.flatMap((subject) => subject?.kind === 'activity' ? [subject.id] : []))].sort();
  const tribeIds = [...new Set(subjects.flatMap((subject) => subject?.kind === 'tribe' ? [subject.id] : []))].sort();

  return useQuery({
    queryKey: ['notification-covers', session?.user.id, activityIds, tribeIds],
    enabled: !!session && (activityIds.length > 0 || tribeIds.length > 0),
    queryFn: async () => {
      const covers = new Map<string, string | null>();
      const batchSize = 100;
      for (let offset = 0; offset < Math.max(activityIds.length, tribeIds.length); offset += batchSize) {
        const activityBatch = activityIds.slice(offset, offset + batchSize);
        const tribeBatch = tribeIds.slice(offset, offset + batchSize);
        const [activities, tribes] = await Promise.all([
          activityBatch.length ? supabase.from('activities').select('id, cover_path').in('id', activityBatch).is('deleted_at', null) : null,
          tribeBatch.length ? supabase.from('tribes').select('id, cover_path').in('id', tribeBatch).eq('status', 'active') : null,
        ]);
        if (activities?.error) throw activities.error;
        if (tribes?.error) throw tribes.error;
        for (const row of activities?.data ?? []) covers.set(`activity:${row.id}`, row.cover_path);
        for (const row of tribes?.data ?? []) covers.set(`tribe:${row.id}`, row.cover_path);
      }
      return covers;
    },
  });
}

export function notificationSubject(n: Notification): string | null {
  const payload = (n.payload ?? {}) as Record<string, unknown>;
  if ((n.type === 'organization_group_created' || n.type === 'tribe_archived' || n.type === 'activity_cancelled')
    && typeof payload.subject_name === 'string') return payload.subject_name;
  if ((n.type === 'tribe_activity_published' || n.type === 'organization_activity_published')
    && typeof payload.activity_title === 'string') return payload.activity_title;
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
