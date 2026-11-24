import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export function useSuperowner(enabled = true) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['superowner', session?.user.id],
    enabled: enabled && !!session,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('is_superowner');
      if (error) throw error;
      return data;
    },
  });
}

export function usePlatformOrganizations(enabled: boolean) {
  return useQuery({
    queryKey: ['platform-organizations'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('organizations')
        .select('id, name, slug, deleted_at')
        .order('name')
        .order('id');
      if (error) throw error;
      return data;
    },
  });
}

export function useDeleteOrganization() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (orgId: string) => {
      const { error } = await supabase.rpc('delete_organization', { p_org: orgId });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries(),
  });
}
