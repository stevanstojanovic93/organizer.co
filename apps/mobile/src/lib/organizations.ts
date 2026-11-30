import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Database } from '@organizer/schemas';
import { supabase } from '@/lib/supabase';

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
