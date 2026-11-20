import { useQuery } from '@tanstack/react-query';

import type { Enums } from '@organizer/schemas';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export interface MyOrg {
  id: string;
  name: string;
  role: Enums<'org_role'>;
}

/** The organization the signed-in user is active in (the first one, until an org switcher exists). */
export function useMyOrg() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: ['my-org', userId],
    enabled: !!userId,
    queryFn: async (): Promise<MyOrg | null> => {
      const { data, error } = await supabase
        .from('organization_members')
        .select('role, organization:organizations (id, name)')
        .eq('user_id', userId!)
        .eq('status', 'active')
        .order('joined_at')
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!data?.organization) return null;
      return { id: data.organization.id, name: data.organization.name, role: data.role };
    },
  });
}

export interface Member {
  userId: string;
  displayName: string;
  department: string | null;
}

/** Active members of an organization with their display names, sorted by name. */
export function useOrgMembers(orgId: string | undefined) {
  return useQuery({
    queryKey: ['org-members', orgId],
    enabled: !!orgId,
    queryFn: async (): Promise<Member[]> => {
      const { data: members, error } = await supabase
        .from('organization_members')
        .select('user_id, department')
        .eq('organization_id', orgId!)
        .eq('status', 'active');
      if (error) throw error;
      const names = await profileNames(members.map((m) => m.user_id));
      return members
        .map((m) => ({ userId: m.user_id, department: m.department, displayName: names.get(m.user_id) ?? '?' }))
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
    },
  });
}

/** Display names for a set of user ids (profiles of colleagues are readable by RLS). */
export async function profileNames(userIds: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return new Map();
  const { data, error } = await supabase.from('profiles').select('id, display_name').in('id', unique);
  if (error) throw error;
  return new Map(data.map((p) => [p.id, p.display_name]));
}
