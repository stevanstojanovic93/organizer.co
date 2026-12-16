import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Enums, Tables } from '@organizer/schemas';
import type { ImagePickerAsset } from 'expo-image-picker';

import { profileSummaries } from '@/lib/org';
import { refreshProfileConsumers } from '@/lib/profile-cache';
import { randomUUID } from '@/lib/random-uuid';
import { supabase } from '@/lib/supabase';
import { pickedImageSource, prepareUploadImage } from '@/lib/upload-image';
import { useAuth } from '@/providers/auth-provider';

export const buildingOrgId = '01a24000-0000-7000-8000-000000000024';
export const buildingPriorities = ['low', 'medium', 'critical'] as const;
export const buildingContacts = ['manager_phone', 'electrician_phone', 'plumber_phone', 'maintenance_phone', 'investor_phone'] as const;
export type BuildingPriority = Enums<'building_issue_priority'>;
export type BuildingIssueStatus = Enums<'building_issue_status'>;
export type BuildingDetails = Omit<Tables<'building_details'>, 'organization_id'>;
export type BuildingResidentProfile = Pick<Tables<'building_resident_profiles'>, 'apartment_number' | 'parking_space_number' | 'apartment_area_m2' | 'water_meter_number' | 'electricity_meter_number' | 'gas_meter_number'>;
const residentProfileKey = ['building-resident-profile', buildingOrgId];
const detailsKey = ['building-details', buildingOrgId];
const issuesKey = ['building-issues', buildingOrgId];
const pageSize = 40;
const issueFields = 'id, title, description, priority, status, created_at, photo_path';
const issuePhotos = () => supabase.storage.from('building-issue-photos');
const photoUrlLifetime = 5 * 60;
const photoUrlRefresh = 4 * 60 * 1000;

export type BuildingIssuePreview = Pick<Tables<'building_issues'>,
  'id' | 'title' | 'description' | 'priority' | 'status' | 'created_at' | 'photo_path' | 'reporter_id'> & {
  reporter: Pick<Tables<'profiles'>, 'display_name' | 'avatar_path'> | null;
};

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
    mutationFn: async (details: Partial<BuildingDetails>) => {
      const { error } = await supabase.from('building_details').update(details)
        .eq('organization_id', buildingOrgId).select('organization_id').single();
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: detailsKey }),
  });
}

export function useBuildingResidentProfile(enabled: boolean) {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: [...residentProfileKey, userId],
    enabled: enabled && !!userId,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('building_resident_profiles')
        .select('apartment_number, parking_space_number, apartment_area_m2, water_meter_number, electricity_meter_number, gas_meter_number')
        .eq('organization_id', buildingOrgId).eq('user_id', userId!).abortSignal(signal).maybeSingle();
      if (error) throw error;
      return data ?? { apartment_number: '', parking_space_number: '', apartment_area_m2: null, water_meter_number: '', electricity_meter_number: '', gas_meter_number: '' };
    },
  });
}

export function useSaveBuildingResidentProfile() {
  const client = useQueryClient();
  const { session } = useAuth();
  return useMutation({
    mutationFn: async ({ displayName, apartment_number, parking_space_number, apartment_area_m2,
      water_meter_number, electricity_meter_number, gas_meter_number }: BuildingResidentProfile & { displayName: string }) => {
      const { error } = await supabase.rpc('update_my_building_resident_profile', {
        p_display_name: displayName.trim(),
        p_apartment_area_m2: apartment_area_m2,
        p_water_meter_number: water_meter_number.trim(),
        p_electricity_meter_number: electricity_meter_number.trim(),
        p_gas_meter_number: gas_meter_number.trim(),
        p_apartment_number: apartment_number.trim(),
        p_parking_space_number: parking_space_number.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => Promise.all([
      client.invalidateQueries({ queryKey: [...residentProfileKey, session?.user.id] }),
      refreshProfileConsumers(client, session?.user.id),
    ]),
  });
}

export function useBuildingIssues(priority?: BuildingPriority, status: 'open' | 'resolved' = 'open', search = '') {
  const { session } = useAuth();
  return useInfiniteQuery({
    queryKey: [...issuesKey, 'list', session?.user.id, status, priority, search],
    enabled: !!session,
    initialPageParam: null as { id: string; created_at: string } | null,
    queryFn: async ({ pageParam, signal }) => {
      let request = supabase.from('building_issues').select(`${issueFields}, reporter_id`)
        .eq('organization_id', buildingOrgId)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(pageSize + 1);
      request = status === 'resolved' ? request.not('resolved_at', 'is', null) : request.is('resolved_at', null);
      if (priority) request = request.eq('priority', priority);
      if (search) {
        // Escape regex metacharacters, then quote the pattern for PostgREST's OR syntax.
        const pattern = JSON.stringify(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        request = request.or(`title.imatch.${pattern},description.imatch.${pattern}`);
      }
      if (pageParam) {
        const { id, created_at } = pageParam;
        request = request.or(`created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id})`);
      }
      const { data, error } = await request.abortSignal(signal);
      if (error) throw error;
      const page = data.slice(0, pageSize);
      const reporters = await profileSummaries(page.flatMap(({ reporter_id }) => reporter_id ? [reporter_id] : []));
      const items: BuildingIssuePreview[] = page.map((issue) => ({
        ...issue,
        reporter: issue.reporter_id ? reporters.get(issue.reporter_id) ?? null : null,
      }));
      return { items, next: data.length > pageSize ? page[pageSize - 1] : undefined };
    },
    getNextPageParam: ({ next }) => next ? { id: next.id, created_at: next.created_at } : undefined,
  });
}

export function useBuildingIssue(id: string) {
  const { session } = useAuth();
  return useQuery({
    queryKey: [...issuesKey, 'detail', session?.user.id, id],
    enabled: !!session && !!id,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('building_issues').select(
        `${issueFields}, resolved_at, reporter_id, blocking_reason`,
      ).eq('organization_id', buildingOrgId).eq('id', id).abortSignal(signal).single();
      if (error) throw error;
      const reporters = await profileSummaries(data.reporter_id ? [data.reporter_id] : []);
      return { ...data, reporter: data.reporter_id ? reporters.get(data.reporter_id) ?? null : null };
    },
  });
}

export function useBuildingIssuePhoto(path: string | null) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['building-issue-photo', session?.user.id, path],
    enabled: !!session && !!path,
    queryFn: async () => {
      const { data, error } = await issuePhotos().createSignedUrl(path!, photoUrlLifetime);
      if (error) throw error;
      return data.signedUrl;
    },
    staleTime: photoUrlRefresh,
    refetchInterval: photoUrlRefresh,
  });
}

export function useReportBuildingIssue() {
  const client = useQueryClient();
  const { session } = useAuth();
  return useMutation({
    mutationFn: async ({ title, description, priority, photo }: {
      title: string;
      description: string;
      priority: BuildingPriority;
      photo: ImagePickerAsset | null;
    }) => {
      if (!session) throw new Error('No active session');
      let photoPath: string | null = null;
      if (photo) {
        const { bytes, extension, contentType } = await prepareUploadImage(pickedImageSource(photo));
        photoPath = `${session.user.id}/${randomUUID()}.${extension}`;
        const { error } = await issuePhotos().upload(photoPath, bytes, { contentType, cacheControl: '0' });
        if (error) throw error;
      }

      try {
        const { error } = await supabase.from('building_issues').insert({
          organization_id: buildingOrgId, title, description, priority, photo_path: photoPath,
        });
        if (error) throw error;
      } catch (error) {
        // Storage permits deletion only while the photo is unattached.
        if (photoPath) await issuePhotos().remove([photoPath]).catch(() => {});
        throw error;
      }
    },
    onSuccess: () => client.invalidateQueries({ queryKey: issuesKey }),
  });
}

export function useSetBuildingIssueStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status, blockingReason }: { id: string; status: BuildingIssueStatus; blockingReason?: string }) => {
      const { error } = await supabase.rpc('set_building_issue_status', {
        p_issue: id,
        p_status: status,
        ...(blockingReason === undefined ? {} : { p_blocking_reason: blockingReason }),
      });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: issuesKey }),
  });
}
