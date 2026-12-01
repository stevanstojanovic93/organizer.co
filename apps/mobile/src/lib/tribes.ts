import { useMemo } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Enums, Tables } from '@organizer/schemas';
import { coverPath, type CoverInput } from '@/lib/cover-images';
import { profileSummaries } from '@/lib/org';
import { containsPattern, directoryList, mergeDirectoryPages, type DirectoryQuery } from '@/lib/list-pagination';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export type TribeRole = Enums<'tribe_role'>;
export type TribeMemberStatus = Enums<'tribe_member_status'>;

export interface TribeListItem {
  id: string;
  name: string;
  description: string | null;
  coverPath: string | null;
  joinPolicy: Enums<'join_policy'>;
  isListed: boolean;
  members: number | null;
  createdByMe: boolean;
  myRole: TribeRole | null;
  myStatus: TribeMemberStatus | null;
}

async function ok<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}

export function useTribes(
  orgId: string | undefined,
  organizationOnly = false,
  options?: DirectoryQuery & { filter: 'all' | 'created' | 'mine' | 'others' },
) {
  const { session } = useAuth();
  const me = session?.user.id;
  const query = useInfiniteQuery({
    queryKey: ['tribes', orgId, me, organizationOnly, options],
    enabled: !!me && (!organizationOnly || !!orgId),
    initialPageParam: 0,
    queryFn: async ({ pageParam: offset, signal }): Promise<{ items: TribeListItem[]; next?: number }> => {
      const request = supabase
        .from('tribes')
        .select('id, organization_id, name, description, cover_path, join_policy, is_listed, created_by, tribe_members (user_id, role, status), active_members:tribe_members()')
        .eq('status', 'active')
        .order('name', { ascending: options?.sort !== 'desc' })
        .order('id');

      if (!orgId) request.is('organization_id', null);
      else if (organizationOnly) request.eq('organization_id', orgId);
      else request.or(`organization_id.is.null,organization_id.eq.${orgId}`);

      if (options) {
        if (options.search) request.ilike('name', containsPattern(options.search));
        if (options.filter === 'created') {
          request.eq('created_by', me!);
        } else if (options.filter !== 'all') {
          request.or(`created_by.is.null,created_by.neq.${me}`);
          request.eq('active_members.user_id', me!).eq('active_members.status', 'active');
          if (options.filter === 'mine') request.not('active_members', 'is', null);
          else request.is('active_members', null);
        }
        request.range(offset, offset + directoryList.pageSize);
      }

      const rows = (await ok(request.abortSignal(signal))) ?? [];
      const hasMore = !!options && rows.length > directoryList.pageSize;
      const items: TribeListItem[] = (hasMore ? rows.slice(0, directoryList.pageSize) : rows).map((t) => {
        const mine = t.tribe_members.find((m) => m.user_id === me);
        return {
          id: t.id,
          name: t.name,
          description: t.description,
          coverPath: t.cover_path,
          joinPolicy: t.join_policy,
          isListed: t.is_listed,
          members: t.organization_id || mine?.status === 'active'
            ? t.tribe_members.filter((m) => m.status === 'active').length
            : null,
          createdByMe: t.created_by === me,
          myRole: mine?.status === 'active' ? mine.role : null,
          myStatus: mine?.status ?? null,
        };
      });
      return { items, next: hasMore ? offset + directoryList.pageSize : undefined };
    },
    getNextPageParam: (page) => page.next,
  });
  const data = useMemo(() => query.data ? mergeDirectoryPages(query.data.pages) : undefined, [query.data]);
  return { ...query, data };
}

export interface TribeMember {
  userId: string;
  displayName: string;
  avatarPath: string | null;
  role: TribeRole;
  status: TribeMemberStatus;
  message: string | null;
}

export interface TribeDetail {
  tribe: Tables<'tribes'>;
  members: TribeMember[];
  me: {
    userId: string;
    role: TribeRole | null;
    status: TribeMemberStatus | null;
  };
  conversationId: string | null;
}

export function useTribe(id: string | undefined) {
  const { session } = useAuth();
  const me = session?.user.id;
  return useQuery({
    queryKey: ['tribe', id, me],
    enabled: !!id && !!me,
    queryFn: async (): Promise<TribeDetail | null> => {
      const tribe = await ok(supabase.from('tribes').select('*').eq('id', id!).maybeSingle());
      if (!tribe) return null;
      const [members, conv] = await Promise.all([
        ok(supabase.from('tribe_members').select('user_id, role, status, message').eq('tribe_id', id!)).then((r) => r ?? []),
        ok(supabase.from('conversations').select('id').eq('kind', 'tribe').eq('subject_id', id!).maybeSingle()),
      ]);
      const profiles = await profileSummaries(members.map((m) => m.user_id));
      const order: Record<TribeRole, number> = {
        leader: 0,
        moderator: 1,
        member: 2,
      };
      const list = members
        .map((m) => ({
          userId: m.user_id,
          role: m.role,
          status: m.status,
          message: m.message,
          displayName: profiles.get(m.user_id)?.display_name ?? '?',
          avatarPath: profiles.get(m.user_id)?.avatar_path ?? null,
        }))
        .sort((a, b) => order[a.role] - order[b.role] || a.displayName.localeCompare(b.displayName));
      const mine = list.find((m) => m.userId === me);
      return {
        tribe,
        members: list,
        me: {
          userId: me!,
          role: mine?.status === 'active' ? mine.role : null,
          status: mine?.status ?? null,
        },
        conversationId: conv?.id ?? null,
      };
    },
  });
}

function useTribeMutation<TVars>(tribeId: string | undefined, fn: (vars: TVars) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['tribe', tribeId] });
      void qc.invalidateQueries({ queryKey: ['tribes'] });
      void qc.invalidateQueries({ queryKey: ['feed'] });
    },
  });
}

export interface TribeInput {
  cover: CoverInput;
  name: string;
  description?: string;
  joinPolicy: Enums<'join_policy'>;
  isListed: boolean;
  memberIds?: string[];
}

function slugify(name: string) {
  const base = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'dj')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'tribe'}-${Math.random().toString(36).slice(2, 6)}`;
}

export function useCreateTribe(orgId: string | undefined) {
  const { session } = useAuth();
  return useTribeMutation(undefined, async (input: TribeInput) =>
    ok(supabase.rpc('create_tribe_with_members', {
      p_group: {
        organization_id: orgId!,
        name: input.name.trim(),
        slug: slugify(input.name),
        description: input.description?.trim() || null,
        join_policy: input.joinPolicy,
        is_listed: input.isListed,
        cover_path: await coverPath(input.cover, session!.user.id),
      },
      p_members: input.memberIds ?? [],
    })),
  );
}

export function useUpdateTribe(tribeId: string) {
  const { session } = useAuth();
  return useTribeMutation(tribeId, async (input: TribeInput) =>
    ok(
      supabase
        .from('tribes')
        .update({
          name: input.name.trim(),
          description: input.description?.trim() || null,
          join_policy: input.joinPolicy,
          is_listed: input.isListed,
          cover_path: await coverPath(input.cover, session!.user.id),
        })
        .eq('id', tribeId),
    ),
  );
}

export const useArchiveTribe = (tribeId: string) =>
  useTribeMutation(tribeId, () => ok(supabase.rpc('archive_tribe', { p_tribe: tribeId })));

export const useJoinTribe = (tribeId: string) =>
  useTribeMutation(tribeId, (message: string | undefined) => ok(supabase.rpc('join_tribe', { p_tribe: tribeId, p_message: message })));
export const useLeaveTribe = (tribeId: string) => useTribeMutation(tribeId, () => ok(supabase.rpc('leave_tribe', { p_tribe: tribeId })));
export const useDecideTribeRequest = (tribeId: string) =>
  useTribeMutation(tribeId, ({ userId, accept }: { userId: string; accept: boolean }) =>
    ok(
      supabase.rpc('decide_tribe_request', {
        p_tribe: tribeId,
        p_user: userId,
        p_accept: accept,
      }),
    ),
  );
export const useSetTribeRole = (tribeId: string) =>
  useTribeMutation(tribeId, ({ userId, role }: { userId: string; role: TribeRole }) =>
    ok(
      supabase.rpc('set_tribe_member_role', {
        p_tribe: tribeId,
        p_user: userId,
        p_role: role,
      }),
    ),
  );
export const useRemoveTribeMember = (tribeId: string) =>
  useTribeMutation(tribeId, ({ userId, ban }: { userId: string; ban: boolean }) =>
    ok(
      supabase.rpc('remove_tribe_member', {
        p_tribe: tribeId,
        p_user: userId,
        p_ban: ban,
      }),
    ),
  );
export const useTransferLeadership = (tribeId: string) =>
  useTribeMutation(tribeId, (userId: string) =>
    ok(
      supabase.rpc('transfer_tribe_leadership', {
        p_tribe: tribeId,
        p_new_leader: userId,
      }),
    ),
  );
export const useAddTribeMembers = (tribeId: string) =>
  useTribeMutation(tribeId, (userIds: string[]) => ok(supabase.rpc('add_tribe_members', { p_tribe: tribeId, p_users: userIds })));
