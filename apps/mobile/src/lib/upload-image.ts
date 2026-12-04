import { randomUUID } from '@/lib/random-uuid';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { ImagePickerAsset } from 'expo-image-picker';
import { Platform } from 'react-native';

const maxImageBytes = 2 * 1024 * 1024;

function imageFormat(buffer: ArrayBuffer) {
  const header = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 12));
  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) return { extension: 'jpg', contentType: 'image/jpeg' };
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => header[index] === byte)) {
    return { extension: 'png', contentType: 'image/png' };
  }
  if (String.fromCharCode(...header.slice(0, 4)) === 'RIFF' && String.fromCharCode(...header.slice(8)) === 'WEBP') {
    return { extension: 'webp', contentType: 'image/webp' };
  }
}

export function pickedImageSource(asset: ImagePickerAsset) {
  return asset.file ?? new File(asset.uri);
}

export async function prepareUploadImage(source: Blob | File) {
  if (source.size <= maxImageBytes) {
    const bytes = await source.arrayBuffer();
    const format = imageFormat(bytes);
    if (format && bytes.byteLength <= maxImageBytes) return { bytes, ...format };
  }

  let temporaryFile: File | undefined;
  let objectUrl: string | undefined;
  try {
    let uri: string;
    if (Platform.OS === 'web') {
      if (!(source instanceof Blob)) throw new Error('avatar_format');
      objectUrl = URL.createObjectURL(source);
      uri = objectUrl;
    } else if (source instanceof File) {
      uri = source.uri;
    } else {
      temporaryFile = new File(Paths.cache, `upload-image-${randomUUID()}`);
      temporaryFile.create();
      temporaryFile.write(new Uint8Array(await source.arrayBuffer()));
      uri = temporaryFile.uri;
    }
    const bytes = await compressUploadImage(uri);
    const format = imageFormat(bytes);
    if (!format) throw new Error('avatar_format');
    return { bytes, ...format };
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    if (temporaryFile?.exists) temporaryFile.delete();
  }
}

async function compressUploadImage(uri: string) {
  for (const maxSize of [2048, 1280, 768, 512]) {
    const context = ImageManipulator.manipulate(uri, { maxWidth: maxSize, maxHeight: maxSize });
    try {
      const image = await context.renderAsync().catch(() => { throw new Error('avatar_format'); });
      try {
        // PNG fallback preserves transparency when the runtime can't encode WebP.
        const result = await image.saveAsync({ format: SaveFormat.WEBP, compress: 0.82 })
          .catch(() => image.saveAsync({ format: SaveFormat.PNG }));
        if (Platform.OS === 'web') {
          try {
            const blob = await (await fetch(result.uri)).blob();
            if (blob.size <= maxImageBytes) return await blob.arrayBuffer();
          } finally {
            URL.revokeObjectURL(result.uri);
          }
        } else {
          const file = new File(result.uri);
          try {
            if (file.size <= maxImageBytes) return await file.arrayBuffer();
          } finally {
            if (file.exists) file.delete();
          }
        }
      } finally {
        image.release();
      }
    } finally {
      context.release();
    }
  }
  throw new Error('avatar_size');
}
