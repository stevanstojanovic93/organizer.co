import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { File } from 'expo-file-system';
import type { ImagePickerAsset } from 'expo-image-picker';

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

export const maxImageBytes = 2 * 1024 * 1024;
const avatarUrlLifetime = 60 * 60;

export function imageFormat(buffer: ArrayBuffer) {
  const header = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 12));
  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) return { extension: 'jpg', contentType: 'image/jpeg' };
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => header[index] === byte)) {
    return { extension: 'png', contentType: 'image/png' };
  }
  if (String.fromCharCode(...header.slice(0, 4)) === 'RIFF' && String.fromCharCode(...header.slice(8)) === 'WEBP') {
    return { extension: 'webp', contentType: 'image/webp' };
  }
  throw new Error('avatar_format');
}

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
        if ((asset.fileSize ?? asset.file?.size ?? 0) > maxImageBytes) throw new Error('avatar_size');
        const bytes = await (asset.file ?? new File(asset.uri)).arrayBuffer();
        if (bytes.byteLength > maxImageBytes) throw new Error('avatar_size');
        const { extension, contentType } = imageFormat(bytes);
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
