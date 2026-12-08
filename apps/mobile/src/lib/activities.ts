import { useCallback, useMemo } from 'react';
import { useFocusEffect } from 'expo-router';
import { randomUUID } from '@/lib/random-uuid';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { coverPath, type CoverInput } from '@/lib/cover-images';

import { platformActivityTypes, savedActivityTypeDefinitions, type ActivityTypeDefinition, type Enums, type Json, type Tables } from '@organizer/schemas';
import { profileSummaries } from '@/lib/org';
import { supabase } from '@/lib/supabase';
import { containsPattern, directoryList, mergeDirectoryPages, type DirectoryQuery } from '@/lib/list-pagination';
import { useActivityClock } from '@/lib/activity-clock';
import { useAuth } from '@/providers/auth-provider';

export type ActivityStatus = Enums<'activity_status'>;
export type ParticipationStatus = Enums<'participation_status'>;
export type Visibility = Enums<'activity_visibility'>;
export type JoinPolicy = Enums<'join_policy'>;

export interface ActivityType {
  id: string;
  key: string;
  /** Display name for custom types (platform types are translated by key). */
  name?: string;
  isCustom: boolean;
  definition: ActivityTypeDefinition | undefined;
}

interface CustomUiSchema {
  name?: string;
  description?: string;
}

/** A custom type has no type-specific fields: just a name, modules and defaults. */
function customDefinition(row: { key: string; modules: string[]; defaults: Json }): ActivityTypeDefinition {
  const defaults = (row.defaults ?? {}) as { min_participants?: number; max_participants?: number | null };
  return {
    key: row.key,
    icon: 'sparkles',
    sortOrder: 100,
    schemaVersion: 1,
    modules: row.modules as ActivityTypeDefinition['modules'],
    defaults: { min_participants: defaults.min_participants ?? 2, max_participants: defaults.max_participants ?? null },
    detailsSchema: { type: 'object', properties: {}, additionalProperties: false },
    uiSchema: { nameKey: '', descriptionKey: '', fields: [] },
  };
}

/** Activity types available to the org: platform types (with their form definition) and approved custom ones. */
export function useActivityTypes(orgId: string | undefined, existingTypeId?: string) {
  return useQuery({
    queryKey: ['activity-types', orgId, existingTypeId],
    enabled: !!orgId,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<ActivityType[]> => {
      const query = supabase
        .from('activity_types')
        .select('id, key, organization_id, ui_schema, defaults, modules')
        .or(`organization_id.is.null,organization_id.eq.${orgId}`);
      const { data, error } = await (existingTypeId
        ? query.eq('id', existingTypeId)
        : query.eq('status', 'active'));
      if (error) throw error;
      const order = new Map(platformActivityTypes.map((t, i) => [t.key, i]));
      return data
        .map((t) => {
          const definitions = existingTypeId ? savedActivityTypeDefinitions : platformActivityTypes;
          const platform = t.organization_id ? undefined : definitions.find((d) => d.key === t.key);
          if (platform) return { id: t.id, key: t.key, isCustom: false, definition: platform };
          if (!t.organization_id) return { id: t.id, key: t.key, isCustom: false, definition: undefined };
          return { id: t.id, key: t.key, isCustom: true, name: (t.ui_schema as CustomUiSchema)?.name ?? t.key, definition: customDefinition(t) };
        })
        .filter((t) => t.definition)
        .sort((a, b) => (order.get(a.key) ?? 99) - (order.get(b.key) ?? 99) || (a.name ?? a.key).localeCompare(b.name ?? b.key));
    },
  });
}

/** Members propose a custom type (pending admin approval); admins create it directly. */
export function useProposeActivityType(orgId: string | undefined, isAdmin: boolean) {
  const qc = useQueryClient();
  const { session } = useAuth();
  return useMutation({
    mutationFn: async (input: { name: string; description?: string; modules: ('orders' | 'teams' | 'checklist' | 'voting')[]; min: number; max: number | null }) => {
      const key =
        input.name
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/đ/gi, 'dj')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 40) || 'custom';
      const { error } = await supabase.from('activity_types').insert({
        organization_id: orgId!,
        key: `${key}_${Math.random().toString(36).slice(2, 6)}`,
        ui_schema: { name: input.name.trim(), description: input.description?.trim() || undefined },
        details_schema: { type: 'object', properties: {}, additionalProperties: false },
        defaults: { min_participants: input.min, max_participants: input.max },
        modules: input.modules,
        status: isAdmin ? 'active' : 'pending',
        created_by: session!.user.id,
      });
      if (error) throw error;
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['activity-types', orgId] });
      void qc.invalidateQueries({ queryKey: ['pending-types', orgId] });
    },
  });
}

export interface FeedItem {
  id: string;
  title: string;
  typeKey: string;
  /** Name of a custom type; platform types are translated by key. */
  typeName?: string;
  status: ActivityStatus;
  visibility: Visibility;
  startsAt: string | null;
  endsAt: string | null;
  location: { kind: string; name?: string };
  maxParticipants: number | null;
  going: number;
  myStatus: ParticipationStatus | null;
  isHost: boolean;
  tribeId: string | null;
  groupName?: string;
  coverPath: string | null;
}

export type ActivitySection = 'happeningNow' | 'today' | 'thisWeek' | 'later' | 'noDate';
export type FeedFilter = ActivitySection | 'created' | `org:${string}`;

/** Upcoming and ongoing activities the user can see (RLS decides visibility). */
export function useFeed(orgId: string | undefined, options?: DirectoryQuery & { filters: FeedFilter[]; organizationIds: string[] }) {
  const { session } = useAuth();
  const me = session?.user.id;
  const query = useInfiniteQuery({
    queryKey: ['feed', orgId, me, options],
    enabled: !!orgId && !!me,
    initialPageParam: { offset: 0, snapshot: '' },
    queryFn: async ({ pageParam, signal }): Promise<{ items: FeedItem[]; next?: { offset: number; snapshot: string } }> => {
      const { offset } = pageParam;
      const snapshot = pageParam.snapshot || new Date().toISOString();
      const filters = options?.filters ?? [];
      const scope = options && filters.length ? options.organizationIds : [orgId!];
      if (!scope.length) return { items: [] };
      const request = supabase
        .from('activities')
        .select(
          'id, title, status, visibility, starts_at, ends_at, location, max_participants, host_id, tribe_id, cover_path, tribes(name), organizations(name), type:activity_types (key, ui_schema, organization_id), participations (user_id, status)',
        )
        .in('organization_id', scope)
        .in('status', ['draft', 'published', 'confirmed', 'full'])
        .is('deleted_at', null)
        .or(`status.neq.draft,host_id.eq.${me}`)
        .order('starts_at', { ascending: options?.sort !== 'desc', nullsFirst: false })
        .order('id');

      if (options) {
        request.or(`ends_at.is.null,ends_at.gt.${snapshot}`);
        const endOfToday = new Date(snapshot);
        endOfToday.setHours(23, 59, 59, 999);
        const week = new Date(Date.parse(snapshot) + 7 * 24 * 3600_000).toISOString();

        const ranges: Record<ActivitySection | 'created', string> = {
          created: `host_id.eq.${me}`,
          happeningNow: `starts_at.lte.${snapshot}`,
          today: `and(starts_at.gt.${snapshot},starts_at.lte.${endOfToday.toISOString()})`,
          thisWeek: `and(starts_at.gt.${endOfToday.toISOString()},starts_at.lte.${week})`,
          later: `starts_at.gt.${week}`,
          noDate: 'starts_at.is.null',
        };
        const clauses = filters.flatMap((filter) => {
          if (filter in ranges) return [ranges[filter as keyof typeof ranges]];
          const id = filter.slice(4);
          return scope.includes(id) ? [`organization_id.eq.${id}`] : [];
        });
        if (filters.length && !clauses.length) return { items: [] };
        if (clauses.length) request.or(clauses.join(','));
        if (options.search) request.ilike('title', containsPattern(options.search));
        request.range(offset, offset + directoryList.pageSize);
      }

      const { data, error } = await request.abortSignal(signal);
      if (error) throw error;
      const hasMore = !!options && data.length > directoryList.pageSize;
      const items: FeedItem[] = (hasMore ? data.slice(0, directoryList.pageSize) : data).map((a) => ({
          id: a.id,
          title: a.title,
          typeKey: a.type?.key ?? '',
          typeName: a.type?.organization_id ? ((a.type.ui_schema as CustomUiSchema)?.name ?? a.type.key) : undefined,
          status: a.status,
          visibility: a.visibility,
          startsAt: a.starts_at,
          endsAt: a.ends_at,
          location: (a.location ?? { kind: 'tbd' }) as FeedItem['location'],
          maxParticipants: a.max_participants,
          going: a.participations.filter((p) => p.status === 'going').length,
          myStatus: a.participations.find((p) => p.user_id === me)?.status ?? null,
          isHost: a.host_id === me,
          tribeId: a.tribe_id,
          groupName: a.tribes?.name ?? a.organizations?.name,
          coverPath: a.cover_path,
        }));
      return { items, next: hasMore ? { offset: offset + directoryList.pageSize, snapshot } : undefined };
    },
    getNextPageParam: (page) => page.next,
  });
  const items = useMemo(() => query.data ? mergeDirectoryPages(query.data.pages) : undefined, [query.data]);
  const times = useMemo(() => items?.flatMap(({ startsAt, endsAt }) => [startsAt, endsAt]), [items]);
  const now = useActivityClock(times);
  const data = useMemo(() => items?.filter(({ endsAt }) => !endsAt || Date.parse(endsAt) > now), [items, now]);
  return { ...query, data, now };
}

export interface Person {
  userId: string;
  displayName: string;
  avatarPath: string | null;
}

export interface ActivityDetail {
  activity: Tables<'activities'>;
  typeKey: string;
  typeName?: string;
  typeModules: string[];
  hosts: (Person & { role: Enums<'activity_host_role'> })[];
  participants: (Person & { status: ParticipationStatus })[];
  invited: (Person & { invitedBy: string | null })[];
  orders: (Tables<'activity_orders'> & { displayName: string })[];
  privateDetails: Record<string, Json> | null;
  me: {
    userId: string;
    status: ParticipationStatus | null;
    isHost: boolean;
    isMainHost: boolean;
    isInvited: boolean;
    invitationAccepted: boolean | null;
  };
}

export function useActivityParticipationRealtime(id: string | undefined) {
  const qc = useQueryClient();
  useFocusEffect(useCallback(() => {
    if (!id) return;
    const refresh = () => { void qc.invalidateQueries({ queryKey: ['activity', id] }); };
    const channel = supabase
      .channel(`activity-participations:${id}:${randomUUID()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'participations', filter: `activity_id=eq.${id}` }, refresh)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') refresh();
      });
    return () => { void supabase.removeChannel(channel); };
  }, [id, qc]));
}

export function useActivity(id: string | undefined) {
  const { session } = useAuth();
  const me = session?.user.id;
  const query = useQuery({
    queryKey: ['activity', id],
    enabled: !!id && !!me,
    queryFn: async (): Promise<ActivityDetail | null> => {
      const { data: activity, error } = await supabase
        .from('activities')
        .select('*, type:activity_types (key, ui_schema, modules, organization_id)')
        .eq('id', id!)
        .maybeSingle();
      if (error) throw error;
      if (!activity) return null;

      const [hosts, participations, invites, orders, privateDetails] = await Promise.all([
        supabase.from('activity_hosts').select('user_id, role').eq('activity_id', id!),
        supabase.from('participations').select('user_id, status, created_at').eq('activity_id', id!).order('created_at'),
        supabase.from('activity_invites').select('user_id, invited_by, accepted').eq('activity_id', id!),
        supabase.from('activity_orders').select('*').eq('activity_id', id!).order('created_at'),
        supabase.from('activity_private_details').select('details').eq('activity_id', id!).maybeSingle(),
      ]);
      for (const r of [hosts, participations, invites, orders, privateDetails]) if (r.error) throw r.error;

      const profiles = await profileSummaries([
        ...(hosts.data ?? []).map((h) => h.user_id),
        ...(participations.data ?? []).map((p) => p.user_id),
        ...(invites.data ?? []).map((i) => i.user_id),
        ...(orders.data ?? []).map((o) => o.user_id),
      ]);
      const person = (userId: string): Person => ({
        userId,
        displayName: profiles.get(userId)?.display_name ?? '?',
        avatarPath: profiles.get(userId)?.avatar_path ?? null,
      });
      const { type, ...row } = activity;
      const myParticipation = participations.data?.find((p) => p.user_id === me);
      const myHost = hosts.data?.find((h) => h.user_id === me);
      const myInvite = invites.data?.find((i) => i.user_id === me);

      return {
        activity: row,
        typeKey: type?.key ?? '',
        typeName: type?.organization_id ? ((type.ui_schema as CustomUiSchema)?.name ?? type.key) : undefined,
        typeModules: type?.modules ?? [],
        hosts: (hosts.data ?? []).map((h) => ({ ...person(h.user_id), role: h.role })),
        participants: (participations.data ?? []).map((p) => ({ ...person(p.user_id), status: p.status })),
        invited: (invites.data ?? []).map((i) => ({ ...person(i.user_id), invitedBy: i.invited_by })),
        orders: (orders.data ?? []).map((o) => ({ ...o, displayName: person(o.user_id).displayName })),
        privateDetails: (privateDetails.data?.details as Record<string, Json> | undefined) ?? null,
        me: {
          userId: me!,
          status: myParticipation?.status ?? null,
          isHost: !!myHost,
          isMainHost: myHost?.role === 'host',
          isInvited: !!myInvite && myInvite.accepted !== false,
          invitationAccepted: myInvite?.accepted ?? null,
        },
      };
    },
  });
  const activity = query.data?.activity;
  const now = useActivityClock([activity?.starts_at, activity?.ends_at]);
  return {
    ...query,
    data: activity?.ends_at && Date.parse(activity.ends_at) <= now ? null : query.data,
    now,
  };
}

export interface NewActivity {
  organizationId: string;
  typeId: string;
  title: string;
  description?: string;
  visibility: Visibility;
  startsAt: Date | null;
  endsAt: Date | null;
  location: { kind: 'office' | 'venue' | 'online' | 'tbd'; name?: string };
  minParticipants: number;
  maxParticipants: number | null;
  joinPolicy: JoinPolicy;
  waitlistEnabled: boolean;
  details: Record<string, Json>;
  privateDetails: Record<string, Json>;
  invitees: string[];
  notifyOrganization?: boolean;
  notifyOfficeId?: string;
  notifyTeamId?: string;
  tribeId?: string | null;
  cover: CoverInput;
  occurrences: Date[];
  copyFields?: Pick<Tables<'activities'>, 'office_id' | 'tags' | 'join_deadline' | 'schema_version'>;
}

/** Creates an activity, its private details and invites. Returns the new activity id. */
export function useCreateActivity() {
  const qc = useQueryClient();
  const { session } = useAuth();
  return useMutation({
    mutationFn: async (input: NewActivity): Promise<string> => {
      const { data, error } = await supabase.rpc('publish_activity_occurrences', {
        p_activity: {
          ...input.copyFields,
          organization_id: input.organizationId,
          type_id: input.typeId,
          tribe_id: input.tribeId ?? null,
          title: input.title.trim(),
          description: input.description?.trim() || null,
          visibility: input.visibility,
          notify_office_id: input.notifyOfficeId,
          notify_team_id: input.notifyTeamId,
          notify_organization: input.notifyOrganization ?? false,
          starts_at: input.startsAt?.toISOString() ?? null,
          ends_at: input.endsAt?.toISOString() ?? null,
          location: input.location,
          min_participants: input.minParticipants,
          max_participants: input.maxParticipants,
          join_policy: input.joinPolicy,
          waitlist_enabled: input.waitlistEnabled,
          details: input.details,
          cover_path: await coverPath(input.cover, session!.user.id, true),
        },
        p_times: input.occurrences.map((date) => date.toISOString()),
        p_private_details: input.privateDetails,
        p_invitees: input.invitees,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['feed'] }),
  });
}

function useActivityMutation<TVars>(activityId: string, fn: (vars: TVars) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['activity', activityId] });
      void qc.invalidateQueries({ queryKey: ['feed'] });
    },
  });
}

async function check<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}

export function useJoinActivity(activityId: string) {
  return useActivityMutation(activityId, (note: string | undefined) =>
    check(supabase.rpc('join_activity', { p_activity: activityId, p_note: note })),
  );
}

export function useRespondToActivityInvite(activityId: string) {
  return useActivityMutation(activityId, (accept: boolean) =>
    check(supabase.rpc('respond_to_activity_invite', { p_activity: activityId, p_accept: accept })),
  );
}

export function useLeaveActivity(activityId: string) {
  return useActivityMutation(activityId, () => check(supabase.rpc('leave_activity', { p_activity: activityId })));
}

export function useCancelActivity(activityId: string) {
  return useActivityMutation(activityId, () => check(supabase.rpc('cancel_activity', { p_activity: activityId })));
}

export function useDecideParticipation(activityId: string) {
  return useActivityMutation(activityId, ({ userId, accept }: { userId: string; accept: boolean }) =>
    check(supabase.rpc('decide_participation', { p_activity: activityId, p_user: userId, p_accept: accept })),
  );
}

export function useInvite(activityId: string) {
  return useActivityMutation(activityId, (userIds: string[]) =>
    check(supabase.rpc('invite_to_activity', { p_activity: activityId, p_users: userIds })),
  );
}

export function useRevokeActivityInvite(activityId: string) {
  return useActivityMutation(activityId, (userId: string) =>
    check(supabase.from('activity_invites').delete().eq('activity_id', activityId).eq('user_id', userId)),
  );
}

export function useAddOrder(activityId: string) {
  const { session } = useAuth();
  return useActivityMutation(activityId, ({ item, note, priceCents }: { item: string; note?: string; priceCents?: number }) =>
    check(
      supabase.from('activity_orders').insert({
        activity_id: activityId,
        user_id: session!.user.id,
        item: item.trim(),
        note: note?.trim() || null,
        price_cents: priceCents ?? null,
      }),
    ),
  );
}

export function useDeleteOrder(activityId: string) {
  return useActivityMutation(activityId, (orderId: string) => check(supabase.from('activity_orders').delete().eq('id', orderId)));
}

export interface ActivityUpdate {
  cover: CoverInput;
  title: string;
  description?: string;
  startsAt: Date | null;
  endsAt: Date | null;
  location: NewActivity['location'];
  minParticipants: number;
  maxParticipants: number | null;
  joinPolicy: JoinPolicy;
  waitlistEnabled: boolean;
  details: Record<string, Json>;
  privateDetails: Record<string, Json>;
}

/** Hosts edit everything except organization, host, type and visibility. */
export function useUpdateActivity(activityId: string) {
  const { session } = useAuth();
  return useActivityMutation(activityId, async (input: ActivityUpdate) => {
    await check(
      supabase
        .from('activities')
        .update({
          title: input.title.trim(),
          description: input.description?.trim() || null,
          schedule_kind: input.startsAt ? 'fixed' : 'open',
          starts_at: input.startsAt?.toISOString() ?? null,
          ends_at: input.endsAt?.toISOString() ?? null,
          location: input.location,
          min_participants: input.minParticipants,
          max_participants: input.maxParticipants,
          join_policy: input.joinPolicy,
          waitlist_enabled: input.waitlistEnabled,
          details: input.details,
          cover_path: await coverPath(input.cover, session!.user.id),
        })
        .eq('id', activityId),
    );
    await check(supabase.from('activity_private_details').upsert({ activity_id: activityId, details: input.privateDetails }));
  });
}

export function useRemoveActivity(activityId: string) {
  return useActivityMutation(activityId, () => check(supabase.rpc('remove_activity', { p_activity: activityId })));
}

export function useAddCoHost(activityId: string) {
  return useActivityMutation(activityId, (userId: string) => check(supabase.rpc('add_co_host', { p_activity: activityId, p_user: userId })));
}

export function useRemoveCoHost(activityId: string) {
  return useActivityMutation(activityId, (userId: string) => check(supabase.rpc('remove_co_host', { p_activity: activityId, p_user: userId })));
}
