import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Database } from '@organizer/schemas';
import { supabase } from '@/lib/supabase';
import { useOnlineUsers } from '@/providers/presence-provider';

type Functions = Database['public']['Functions'];
export type Organization = Functions['organization_directory']['Returns'][number];

export function useOrganizations() {
  return useQuery({
    queryKey: ['organizations'],
    staleTime: 15_000,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('organization_directory');
      if (error) throw error;
      return data;
    },
  });
}

/** Live totals for organizations whose membership roster the caller may read. */
export function useOrganizationOnlineCounts(organizations: Organization[] | undefined) {
  const online = useOnlineUsers();
  const ids = (organizations ?? []).filter((org) => org.my_status === 'active').map((org) => org.id).sort();
  const { data: members } = useQuery({
    queryKey: ['organization-online-members', ids],
    enabled: ids.length > 0,
    refetchInterval: 30_000,
    queryFn: async () => {
      const members: { organization_id: string; user_id: string }[] = [];
      const pageSize = 500;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await supabase.from('organization_members').select('organization_id, user_id')
          .in('organization_id', ids).eq('status', 'active')
          .order('organization_id').order('user_id').range(offset, offset + pageSize - 1);
        if (error) throw error;
        members.push(...data);
        if (data.length < pageSize) return members;
      }
    },
  });

  const counts = new Map<string, number>();
  if (members) {
    ids.forEach((id) => counts.set(id, 0));
    for (const member of members) {
      if (online.has(member.user_id)) {
        const count = counts.get(member.organization_id) ?? 0;
        counts.set(member.organization_id, count + 1);
      }
    }
  }
  return counts;
}

export function useOrganizationAction(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: Omit<Functions['organization_action']['Args'], 'p_org'>) => {
      const { error } = await supabase.rpc('organization_action', { ...input, p_org: id });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries(),
  });
}
