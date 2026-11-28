import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Enums } from '@organizer/schemas';
import { preferences } from '@/lib/preferences';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export interface MyOrg {
  id: string;
  name: string;
  role: Enums<'org_role'>;
}

export interface Membership extends MyOrg {
  status: Enums<'member_status'>;
}

const ACTIVE_ORG_KEY = 'organizer.activeOrg';

/** All of the user's memberships (active, pending, suspended). */
export function useMemberships() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: ['memberships', userId],
    enabled: !!userId,
    queryFn: async (): Promise<Membership[]> => {
      // A function, not a join: pending and suspended members cannot read organizations.
      const { data, error } = await supabase.rpc('my_memberships');
      if (error) throw error;
      return (data ?? []).map((m) => ({ id: m.organization_id, name: m.name, role: m.role, status: m.status }));
    },
  });
}

/** The organization the user is working in: the one they picked, else their first active one. */
export function useMyOrg() {
  const memberships = useMemberships();
  const active = (memberships.data ?? []).filter((m) => m.status === 'active');
  const picked = preferences.get(ACTIVE_ORG_KEY);
  const org = active.find((m) => m.id === picked) ?? active[0] ?? null;
  return {
    data: org ? { id: org.id, name: org.name, role: org.role } : null,
    isLoading: memberships.isLoading,
    error: memberships.error,
  };
}

export function useSwitchOrg() {
  const qc = useQueryClient();
  return (orgId: string) => {
    preferences.set(ACTIVE_ORG_KEY, orgId);
    void qc.invalidateQueries();
  };
}

export function useCreateOrganization() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ name }: { name: string }) => {
      const slug =
        name
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/đ/gi, 'dj')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 50) || 'org';
      const { data, error } = await supabase.rpc('create_organization', { p_name: name.trim(), p_slug: `${slug}-${Math.random().toString(36).slice(2, 6)}` });
      if (error) throw error;
      preferences.set(ACTIVE_ORG_KEY, data);
      return data;
    },
    onSuccess: () => qc.invalidateQueries(),
  });
}

export interface Member {
  userId: string;
  displayName: string;
  department: string | null;
  officeId: string | null;
}

/** Active members of an organization with their display names, sorted by name. */
export function useOrgMembers(orgId: string | undefined) {
  return useQuery({
    queryKey: ['org-members', orgId],
    enabled: !!orgId,
    queryFn: async (): Promise<Member[]> => {
      const { data: members, error } = await supabase
        .from('organization_members')
        .select('user_id, department, office_id')
        .eq('organization_id', orgId!)
        .eq('status', 'active');
      if (error) throw error;
      const names = await profileNames(members.map((m) => m.user_id));
      return members
        .map((m) => ({ userId: m.user_id, department: m.department, officeId: m.office_id, displayName: names.get(m.user_id) ?? '?' }))
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
    },
  });
}

/** Display names for a set of user ids (profiles of colleagues are readable by RLS). */
export async function profileNames(userIds: string[]): Promise<Map<string, string>> {
  const profiles = await profileSummaries(userIds);
  return new Map(Array.from(profiles, ([id, profile]) => [id, profile.display_name]));
}

export async function profileSummaries(userIds: string[]) {
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return new Map<string, { display_name: string; avatar_path: string | null }>();
  const { data, error } = await supabase.from('profiles').select('id, display_name, avatar_path').in('id', unique);
  if (error) throw error;
  return new Map(data.map((profile) => [profile.id, profile]));
}

/** Whether the organization's plan includes a feature (e.g. 'custom_activity_types'). */
export function useHasFeature(orgId: string | undefined, feature: string) {
  return useQuery({
    queryKey: ['feature', orgId, feature],
    enabled: !!orgId,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('has_feature', { org: orgId!, feature });
      if (error) throw error;
      return !!data;
    },
  });
}
