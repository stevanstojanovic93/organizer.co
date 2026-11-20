import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

async function ok<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}

export function useMyProfile(orgId: string | undefined) {
  const { session } = useAuth();
  const me = session?.user.id;
  return useQuery({
    queryKey: ['my-profile', me, orgId],
    enabled: !!me,
    queryFn: async () => {
      const profile = await ok(supabase.from('profiles').select('*').eq('id', me!).single());
      const membership = orgId
        ? await ok(
            supabase
              .from('organization_members')
              .select('department, office_id, role')
              .eq('organization_id', orgId)
              .eq('user_id', me!)
              .maybeSingle(),
          )
        : null;
      return { profile, membership, email: session?.user.email ?? '' };
    },
  });
}

export function useUpdateProfile(orgId: string | undefined) {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ displayName, department, officeId }: { displayName: string; department: string; officeId: string | null }) => {
      await ok(supabase.from('profiles').update({ display_name: displayName.trim() }).eq('id', session!.user.id));
      if (orgId) {
        await ok(
          supabase.rpc('update_my_membership', {
            p_org: orgId,
            p_department: department.trim(),
            // The function accepts null to clear the office.
            p_office: officeId as string,
          }),
        );
      }
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['my-profile'] });
      void qc.invalidateQueries({ queryKey: ['org-members'] });
    },
  });
}
