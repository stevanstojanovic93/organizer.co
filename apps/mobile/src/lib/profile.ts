import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from '@/lib/random-uuid';
import type { ImagePickerAsset } from 'expo-image-picker';

import { refreshProfileConsumers } from '@/lib/profile-cache';
import { supabase } from '@/lib/supabase';
import { pickedImageSource, prepareUploadImage } from '@/lib/upload-image';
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
    // The display name may already have been written if the membership update failed.
    onSettled: () => refreshProfileConsumers(qc, session?.user.id),
  });
}

const avatarUrlLifetime = 60 * 60;

export function useAvatarUrl(path: string | null) {
  const { session } = useAuth();
  const me = session?.user.id;
  return useQuery({
    queryKey: ['profile-avatar', me, path],
    enabled: !!me && !!path,
    queryFn: async () => (await ok(supabase.storage.from('avatars').createSignedUrl(path!, avatarUrlLifetime)))?.signedUrl ?? null,
    staleTime: 45 * 60 * 1000,
    refetchInterval: 45 * 60 * 1000,
  });
}

export function useUpdateAvatar() {
  const { session } = useAuth();
  const qc = useQueryClient();
  const me = session?.user.id;
  return useMutation({
    mutationFn: async (asset: ImagePickerAsset | null) => {
      if (!me) throw new Error('missing_session');
      const profile = () => supabase.from('profiles').select('avatar_path').eq('id', me).single();
      const previous = await ok(profile());
      if (!previous) throw new Error('missing_profile');
      const oldPath = previous.avatar_path;
      const storage = supabase.storage.from('avatars');
      let newPath: string | null = null;
      if (asset) {
        const { bytes, extension, contentType } = await prepareUploadImage(pickedImageSource(asset));
        newPath = `${me}/${randomUUID()}.${extension}`;
        await ok(storage.upload(newPath, bytes, { contentType }));
      }

      const update = supabase.from('profiles').update({ avatar_path: newPath }).eq('id', me);
      const { data, error } = await (oldPath === null ? update.is('avatar_path', null) : update.eq('avatar_path', oldPath))
        .select('avatar_path')
        .maybeSingle();
      if (!data || error) {
        // The server may already have committed the new path if the connection dropped.
        const { data: current, error: readError } = await profile();
        if (readError || current?.avatar_path !== newPath) {
          if (!readError && newPath) await storage.remove([newPath]);
          throw error ?? readError ?? new Error('avatar_conflict');
        }
      }
      if (oldPath?.startsWith(`${me}/`)) await storage.remove([oldPath]);
    },
    onSettled: () => Promise.all([
      qc.invalidateQueries({ queryKey: ['my-profile', me] }),
      qc.invalidateQueries({ queryKey: ['messages'] }),
    ]),
  });
}
