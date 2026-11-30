import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Enums, Tables } from '@organizer/schemas';
import { profileNames, profileSummaries } from '@/lib/org';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export type OrgRole = Enums<'org_role'>;

/** Unwraps a Supabase response; list queries return [] rather than null when there is no error. */
async function ok<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<NonNullable<T>> {
  const { data, error } = await p;
  if (error) throw error;
  return (data ?? []) as NonNullable<T>;
}

function useOrgMutation<TVars, TData>(keys: string[][], fn: (vars: TVars) => Promise<TData>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => {
      for (const k of keys) void qc.invalidateQueries({ queryKey: k });
    },
  });
}

// Reports ------------------------------------------------------------------------------

export type ReportSubject = 'activity' | 'tribe' | 'user';

export function useReport() {
  const { session } = useAuth();
  return useMutation({
    mutationFn: ({
      orgId,
      subjectType,
      subjectId,
      reason,
    }: {
      orgId: string;
      subjectType: ReportSubject;
      subjectId: string;
      reason: string;
    }) =>
      ok(
        supabase.from('reports').insert({
          organization_id: orgId,
          subject_type: subjectType,
          subject_id: subjectId,
          reporter_id: session!.user.id,
          reason: reason.trim(),
        }),
      ),
  });
}

export interface QueueReport {
  id: string;
  kind: 'report' | 'message';
  subjectType: string;
  subjectId: string;
  reason: string;
  reporter: string;
  createdAt: string;
  messageBody?: string;
  messageId?: string;
}

/** Open reports (activities, tribes, users) and reported messages, newest first. */
export function useReportQueue(orgId: string | undefined) {
  return useQuery({
    queryKey: ['reports', orgId],
    enabled: !!orgId,
    queryFn: async (): Promise<QueueReport[]> => {
      const [reports, messageReports] = await Promise.all([
        ok(
          supabase.from('reports').select('*').eq('organization_id', orgId!).eq('status', 'open').order('created_at', { ascending: false }),
        ),
        ok(
          supabase
            .from('message_reports')
            .select('*, message:messages (id, body, author_id)')
            .eq('organization_id', orgId!)
            .eq('status', 'open')
            .order('created_at', { ascending: false }),
        ),
      ]);
      const names = await profileNames([...reports.map((r) => r.reporter_id), ...messageReports.map((r) => r.reporter_id)]);
      return [
        ...reports.map((r) => ({
          id: r.id,
          kind: 'report' as const,
          subjectType: r.subject_type,
          subjectId: r.subject_id,
          reason: r.reason,
          reporter: names.get(r.reporter_id) ?? '?',
          createdAt: r.created_at,
        })),
        ...messageReports.map((r) => ({
          id: r.id,
          kind: 'message' as const,
          subjectType: 'message',
          subjectId: r.message_id,
          reason: r.reason,
          reporter: names.get(r.reporter_id) ?? '?',
          createdAt: r.created_at,
          messageBody: r.message?.body ?? '',
          messageId: r.message?.id,
        })),
      ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
  });
}

export const useHandleReport = (orgId: string | undefined) =>
  useOrgMutation([['reports', orgId!]], ({ id, status }: { id: string; status: 'actioned' | 'dismissed' }) =>
    ok(supabase.rpc('handle_report', { p_report: id, p_status: status })),
  );

export const useDismissMessageReport = (orgId: string | undefined) =>
  useOrgMutation([['reports', orgId!]], (id: string) =>
    ok(
      supabase.rpc('handle_message_report', {
        p_report: id,
        p_status: 'dismissed',
      }),
    ),
  );

export const useModeratorDeleteMessage = (orgId: string | undefined) =>
  useOrgMutation([['reports', orgId!], ['messages']], (messageId: string) =>
    ok(supabase.rpc('remove_reported_message', { p_message: messageId })),
  );

export const useModeratorRemoveActivity = (orgId: string | undefined) =>
  useOrgMutation([['reports', orgId!], ['feed']], ({ activityId, reason }: { activityId: string; reason?: string }) =>
    ok(
      supabase.rpc('remove_activity', {
        p_activity: activityId,
        p_reason: reason,
      }),
    ),
  );

// Members ------------------------------------------------------------------------------

export interface AdminMember {
  avatarPath: string | null;
  userId: string;
  displayName: string;
  role: OrgRole;
  status: Enums<'member_status'>;
  department: string | null;
  officeId: string | null;
}

export function useAdminMembers(orgId: string | undefined) {
  return useQuery({
    queryKey: ['admin-members', orgId],
    enabled: !!orgId,
    queryFn: async (): Promise<AdminMember[]> => {
      const rows = await ok(supabase.from('organization_members').select('*').eq('organization_id', orgId!));
      const profiles = await profileSummaries(rows.map((r) => r.user_id));
      const order: Record<OrgRole, number> = {
        owner: 0,
        admin: 1,
        moderator: 2,
        member: 3,
        guest: 4,
      };
      return rows
        .map((r) => ({
          userId: r.user_id,
          displayName: profiles.get(r.user_id)?.display_name ?? '?',
          avatarPath: profiles.get(r.user_id)?.avatar_path ?? null,
          role: r.role,
          status: r.status,
          department: r.department,
          officeId: r.office_id,
        }))
        .sort((a, b) => order[a.role] - order[b.role] || a.displayName.localeCompare(b.displayName));
    },
  });
}

const memberKeys = (orgId?: string) => [
  ['admin-members', orgId!],
  ['org-members', orgId!],
];

export const useDecideMember = (orgId: string | undefined) =>
  useOrgMutation(memberKeys(orgId), ({ userId, approve }: { userId: string; approve: boolean }) =>
    ok(
      supabase.rpc('decide_member_approval', {
        p_org: orgId!,
        p_user: userId,
        p_approve: approve,
      }),
    ),
  );
export const useSetMemberRole = (orgId: string | undefined) =>
  useOrgMutation(memberKeys(orgId), ({ userId, role }: { userId: string; role: OrgRole }) =>
    ok(
      supabase.rpc('set_member_role', {
        p_org: orgId!,
        p_user: userId,
        p_role: role,
      }),
    ),
  );
export const useRemoveMember = (orgId: string | undefined) =>
  useOrgMutation(memberKeys(orgId), (userId: string) => ok(supabase.rpc('remove_member', { p_org: orgId!, p_user: userId })));

// Invitations ----------------------------------------------------------------------------

export function useInvitations(orgId: string | undefined) {
  return useQuery({
    queryKey: ['invitations', orgId],
    enabled: !!orgId,
    queryFn: () =>
      ok(
        supabase
          .from('invitations')
          .select('*')
          .eq('organization_id', orgId!)
          .is('accepted_at', null)
          .order('created_at', { ascending: false }),
      ),
  });
}

/** Returns the one-time invite token; the token is used to send the invitation email. */
export const useCreateInvitation = (orgId: string | undefined) =>
  useOrgMutation([['invitations', orgId!]], ({ email, role }: { email: string; role: OrgRole }) =>
    ok(
      supabase.rpc('create_invitation', {
        p_org: orgId!,
        p_email: email.trim(),
        p_role: role,
      }),
    ),
  );
export const useDeleteInvitation = (orgId: string | undefined) =>
  useOrgMutation([['invitations', orgId!]], (id: string) => ok(supabase.from('invitations').delete().eq('id', id)));

export function useAcceptInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (token: string) => ok(supabase.rpc('accept_invitation', { p_token: token })),
    onSuccess: () => qc.invalidateQueries(),
  });
}

// Offices, domains, activity types, audit log ---------------------------------------------

export function useOffices(orgId: string | undefined) {
  return useQuery({
    queryKey: ['offices', orgId],
    enabled: !!orgId,
    queryFn: () => ok(supabase.from('offices').select('*').eq('organization_id', orgId!).order('name')),
  });
}
export const useAddOffice = (orgId: string | undefined) =>
  useOrgMutation([['offices', orgId!]], ({ name, city }: { name: string; city?: string }) =>
    ok(
      supabase.from('offices').insert({
        organization_id: orgId!,
        name: name.trim(),
        city: city?.trim() || null,
      }),
    ),
  );
export const useDeleteOffice = (orgId: string | undefined) =>
  useOrgMutation([['offices', orgId!]], (id: string) => ok(supabase.from('offices').delete().eq('id', id)));

export function useDomains(orgId: string | undefined) {
  return useQuery({
    queryKey: ['domains', orgId],
    enabled: !!orgId,
    queryFn: () => ok(supabase.from('organization_domains').select('*').eq('organization_id', orgId!).order('domain')),
  });
}
export const useAddDomain = (orgId: string | undefined) =>
  useOrgMutation([['domains', orgId!]], (domain: string) =>
    ok(
      supabase.from('organization_domains').insert({
        organization_id: orgId!,
        domain: domain.trim().toLowerCase(),
      }),
    ),
  );
export const useDeleteDomain = (orgId: string | undefined) =>
  useOrgMutation([['domains', orgId!]], (id: string) => ok(supabase.from('organization_domains').delete().eq('id', id)));
export const useVerifyDomain = (orgId: string | undefined) =>
  useOrgMutation([['domains', orgId!]], async (domainId: string) => {
    const { data, error } = await supabase.functions.invoke<{
      verified: boolean;
      error?: string;
    }>('verify-domain', { body: { domainId } });
    if (error) throw error;
    return data;
  });

export function usePendingActivityTypes(orgId: string | undefined) {
  return useQuery({
    queryKey: ['pending-types', orgId],
    enabled: !!orgId,
    queryFn: async () => {
      const rows = await ok(
        supabase.from('activity_types').select('id, key, ui_schema, modules, created_by, created_at').eq('organization_id', orgId!).eq('status', 'pending'),
      );
      const names = await profileNames(rows.map((r) => r.created_by).filter((x): x is string => !!x));
      return rows.map((r) => ({
        ...r,
        name: ((r.ui_schema ?? {}) as { name?: string }).name ?? r.key,
        proposer: r.created_by ? (names.get(r.created_by) ?? '?') : '?',
      }));
    },
  });
}
export const useDecideActivityType = (orgId: string | undefined) =>
  useOrgMutation(
    [
      ['pending-types', orgId!],
      ['activity-types', orgId!],
    ],
    ({ id, approve }: { id: string; approve: boolean }) =>
      ok(
        supabase.rpc('decide_activity_type', {
          p_type: id,
          p_approve: approve,
        }),
      ),
  );

export function useAuditLog(orgId: string | undefined) {
  return useQuery({
    queryKey: ['audit', orgId],
    enabled: !!orgId,
    queryFn: async (): Promise<(Tables<'audit_log'> & { actorName: string })[]> => {
      const rows = await ok(
        supabase.from('audit_log').select('*').eq('organization_id', orgId!).order('created_at', { ascending: false }).limit(100),
      );
      const names = await profileNames(rows.map((r) => r.actor_id).filter((x): x is string => !!x));
      return rows.map((r) => ({
        ...r,
        actorName: r.actor_id ? (names.get(r.actor_id) ?? '?') : 'system',
      }));
    },
  });
}

export const useSetMemberStatus = (orgId: string | undefined) =>
  useOrgMutation(memberKeys(orgId), ({ userId, status }: { userId: string; status: 'active' | 'suspended' }) =>
    ok(supabase.rpc('set_member_status', { p_org: orgId!, p_user: userId, p_status: status })),
  );

export const useArchiveTribe = (orgId: string | undefined) =>
  useOrgMutation([['reports', orgId!], ['tribes', orgId!]], ({ tribeId, reason }: { tribeId: string; reason?: string }) =>
    ok(supabase.rpc('archive_tribe', { p_tribe: tribeId, p_reason: reason })),
  );

/** Emails the invitation through the send-invite Edge Function (Supabase Auth mailer). */
export function useSendInviteEmail() {
  return useMutation({
    mutationFn: async ({ token, redirectBase }: { token: string; redirectBase: string }) => {
      const { data, error } = await supabase.functions.invoke<{ sent?: string; error?: string }>('send-invite', { body: { token, redirectBase } });
      if (error) throw error;
      return data;
    },
  });
}

export function usePlan(orgId: string | undefined) {
  return useQuery({
    queryKey: ['plan', orgId],
    enabled: !!orgId,
    queryFn: async () => {
      const [subscription, plans] = await Promise.all([
        supabase.from('organization_subscriptions').select('*').eq('organization_id', orgId!).maybeSingle(),
        supabase.from('plans').select('*').order('sort_order'),
      ]);
      if (subscription.error) throw subscription.error;
      if (plans.error) throw plans.error;
      return { subscription: subscription.data, plans: plans.data ?? [] };
    },
  });
}
