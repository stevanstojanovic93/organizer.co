import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Enums, Tables } from '@organizer/schemas';

import { supabase } from '@/lib/supabase';

export const buildingOrgId = '01a24000-0000-7000-8000-000000000024';
export const buildingPriorities = ['low', 'medium', 'critical'] as const;
export const buildingContacts = ['manager_phone', 'electrician_phone', 'plumber_phone', 'maintenance_phone'] as const;
export type BuildingPriority = Enums<'building_issue_priority'>;
export type BuildingDetails = Omit<Tables<'building_details'>, 'organization_id'>;
const detailsKey = ['building-details', buildingOrgId];
const issuesKey = ['building-issues', buildingOrgId];
const pageSize = 40;

export function useBuildingDetails(enabled = true) {
  return useQuery({
    queryKey: detailsKey,
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('building_details').select('*').eq('organization_id', buildingOrgId).single();
      if (error) throw error;
      return data;
    },
  });
}

export function useSaveBuildingDetails() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (details: BuildingDetails) => {
      const { error } = await supabase.from('building_details').update(details)
        .eq('organization_id', buildingOrgId).select('organization_id').single();
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: detailsKey }),
  });
}

export function useBuildingIssues() {
  return useInfiniteQuery({
    queryKey: issuesKey,
    initialPageParam: null as { id: string; created_at: string } | null,
    queryFn: async ({ pageParam, signal }) => {
      let request = supabase.from('building_issues').select('id, description, priority, created_at')
        .eq('organization_id', buildingOrgId).is('resolved_at', null)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(pageSize + 1);
      if (pageParam) {
        const { id, created_at } = pageParam;
        request = request.or(`created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id})`);
      }
      const { data, error } = await request.abortSignal(signal);
      if (error) throw error;
      return { items: data.slice(0, pageSize), next: data.length > pageSize ? data[pageSize - 1] : undefined };
    },
    getNextPageParam: ({ next }) => next ? { id: next.id, created_at: next.created_at } : undefined,
  });
}

export function useReportBuildingIssue() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ description, priority }: { description: string; priority: BuildingPriority }) => {
      const { error } = await supabase.from('building_issues').insert({ organization_id: buildingOrgId, description, priority });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: issuesKey }),
  });
}

export function useResolveBuildingIssue() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('building_issues').update({ resolved_at: new Date().toISOString() })
        .eq('organization_id', buildingOrgId).eq('id', id).is('resolved_at', null);
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: issuesKey }),
  });
}
