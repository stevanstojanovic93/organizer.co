import { File } from 'expo-file-system';
import { getDocumentAsync } from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { Platform } from 'react-native';

const documentTypes: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
};

export const chatAttachmentBucket = 'chat-attachments';
const attachmentSizeLimit = 5 * 1024 * 1024;

export interface ChatAttachment {
  name: string;
  type: string;
  bytes: ArrayBuffer;
}

export function attachmentPath(authorId: string, conversationId: string, messageId: string) {
  return [authorId, conversationId, messageId].join('/');
}

export async function pickChatDocument(): Promise<ChatAttachment | null> {
  const result = await getDocumentAsync({
    type: Platform.OS === 'web'
      ? Object.keys(documentTypes).map((extension) => '.' + extension)
      : Object.values(documentTypes),
    copyToCacheDirectory: true,
    base64: false,
  });
  if (result.canceled) return null;
  const asset = result.assets[0]!;
  const extension = asset.name.split('.').pop()?.toLowerCase() ?? '';
  const type = Object.hasOwn(documentTypes, extension) ? documentTypes[extension] : undefined;
  if (!type || (asset.size ?? 0) > attachmentSizeLimit) throw new Error('Invalid attachment');
  const bytes = await (asset.file ?? new File(asset.uri)).arrayBuffer();
  if (bytes.byteLength > attachmentSizeLimit || bytes.byteLength === 0) throw new Error('Invalid attachment');
  return { name: asset.name.slice(0, 200), type, bytes };
}

export async function pickChatPhoto(): Promise<ChatAttachment | null> {
  const result = await launchImageLibraryAsync({ mediaTypes: ['images'] });
  if (result.canceled) return null;
  const asset = result.assets[0]!;
  const context = ImageManipulator.manipulate(asset.uri, { maxWidth: 960, maxHeight: 960 });
  try {
    const image = await context.renderAsync();
    try {
      const { uri } = await image.saveAsync({ compress: 0.72, format: SaveFormat.JPEG });
      const bytes = Platform.OS === 'web'
        ? await (await fetch(uri)).arrayBuffer()
        : await new File(uri).arrayBuffer();
      if (Platform.OS === 'web') URL.revokeObjectURL(uri);
      const name = (asset.fileName?.replace(/\.[^.]+$/, '').slice(0, 196) || 'photo') + '.jpg';
      return { name, type: 'image/jpeg', bytes };
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}
