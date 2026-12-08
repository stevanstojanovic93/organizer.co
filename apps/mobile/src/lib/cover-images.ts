import { useQuery } from '@tanstack/react-query';
import { randomUUID } from '@/lib/random-uuid';
import type { File } from 'expo-file-system';
import type { ImagePickerAsset } from 'expo-image-picker';

import { pickedImageSource, prepareUploadImage } from './upload-image';
import { supabase } from './supabase';

const bucket = () => supabase.storage.from('covers');
const urlLifetime = 60 * 60;

export type CoverInput = ImagePickerAsset | string | null;

export async function coverPath(input: CoverInput, userId: string, copy = false) {
  if (!input) return null;
  if (typeof input === 'string' && (!copy || input.startsWith(`${userId}/`))) return input;

  let source: Blob | File;
  if (typeof input === 'string') {
    const { data, error } = await bucket().download(input);
    if (error) throw error;
    source = data;
  } else {
    source = pickedImageSource(input);
  }
  const { bytes, extension, contentType } = await prepareUploadImage(source);
  const path = `${userId}/${randomUUID()}.${extension}`;
  const { error } = await bucket().upload(path, bytes, { contentType });
  if (error) throw error;
  return path;
}

export function useCoverUrl(path: string | null) {
  return useQuery({
    queryKey: ['cover', path],
    enabled: !!path,
    queryFn: async () => {
      const { data, error } = await bucket().createSignedUrl(path!, urlLifetime);
      if (error) throw error;
      return data.signedUrl;
    },
    staleTime: 45 * 60 * 1000,
    refetchInterval: 45 * 60 * 1000,
  });
}
