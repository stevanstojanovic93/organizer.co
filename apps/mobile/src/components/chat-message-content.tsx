import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Image, Linking, Modal, Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, cn, Text } from '@organizer/ui';
import { CancelButton } from '@/components/cancel-button';
import { SwipePressable } from '@/components/swipe-actions';
import { attachmentPath, chatAttachmentBucket } from '@/lib/chat-attachments';
import { messageLinks } from '@/lib/chat-links';
import type { ChatMessage } from '@/lib/chat';
import { supabase } from '@/lib/supabase';

export function ChatMessageContent({ message, mine, onLongPress }: { message: ChatMessage; mine: boolean; onLongPress?: () => void }) {
  const { t } = useTranslation();
  const { attachment_name: name, body, link_preview: preview } = message;
  const color = mine ? 'text-primary-foreground' : 'text-foreground';
  const showBody = !name || body !== name;
  const parts = showBody ? messageLinks(body) : [];
  const firstUrl = parts.find((part) => part.url)?.url;
  const metadata = preview && typeof preview === 'object' && !Array.isArray(preview) ? preview : null;

  return (
    <View className="min-w-0 gap-2">
      {showBody ? (
        <Text className={cn(color, 'web:[overflow-wrap:anywhere]')}>
          {parts.map(({ text, url }, index) => url
            ? <Text key={index} role="link" className={cn(color, 'underline')} onLongPress={onLongPress} onPress={() => void Linking.openURL(url).catch(() => undefined)}>{text}</Text>
            : text)}
        </Text>
      ) : null}
      {firstUrl && typeof metadata?.title === 'string' ? (
        <SwipePressable accessibilityRole="link" onLongPress={onLongPress} onPress={() => void Linking.openURL(firstUrl).catch(() => undefined)}
          className="gap-1 rounded-lg border border-border bg-card px-3 py-2">
          {typeof metadata.site === 'string' ? <Text variant="muted" className="text-xs" numberOfLines={1}>{metadata.site}</Text> : null}
          <Text className="font-semibold" numberOfLines={2}>{metadata.title}</Text>
          {typeof metadata.description === 'string' ? <Text variant="muted" numberOfLines={3}>{metadata.description}</Text> : null}
        </SwipePressable>
      ) : null}
      {name && !isChatPhoto(message) ? <MessageAttachment message={message} name={name} color={color} label={t('chat:downloadAttachment', { name })} onLongPress={onLongPress} /> : null}
    </View>
  );
}

export function isChatPhoto(message: ChatMessage) {
  return !message.deleted_at && !!message.attachment_name && message.attachment_type === 'image/jpeg';
}

async function attachmentUrl(message: ChatMessage, downloadName?: string) {
  const path = attachmentPath(message.author_id, message.conversation_id, message.id);
  const { data, error } = await supabase.storage.from(chatAttachmentBucket)
    .createSignedUrl(path, 300, downloadName ? { download: downloadName } : undefined);
  if (error) throw error;
  return data.signedUrl;
}

export function ChatPhoto({ message, thumbnail = false, onLongPress }: { message: ChatMessage; thumbnail?: boolean; onLongPress?: () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const photoUrl = useQuery({
    queryKey: ['chat-attachment-photo', message.conversation_id, message.id],
    queryFn: () => attachmentUrl(message),
    staleTime: 240_000,
  });
  const uri = photoUrl.data;
  const close = () => setOpen(false);
  const name = message.attachment_name ?? '';
  if (thumbnail) {
    return uri ? <Image source={{ uri }} style={{ width: 36, height: 36 }} className="rounded-lg" resizeMode="cover" /> : null;
  }
  return (
    <View className="max-w-full gap-1">
      {uri ? (
        <SwipePressable accessibilityRole="button" accessibilityLabel={t('chat:previewPhoto', { name })} onLongPress={onLongPress} onPress={() => setOpen(true)}>
          <Image source={{ uri }} style={{ width: 232, maxWidth: '100%', height: 174 }} resizeMode="contain"
            onLoad={() => setFailed(false)} onError={() => setFailed(true)} />
        </SwipePressable>
      ) : null}
      {photoUrl.isPending ? <Text variant="muted">{t('common:states.loading')}</Text> : null}
      {photoUrl.isError || failed ? (
        <Button variant="outline" size="sm" onPress={() => { setFailed(false); void photoUrl.refetch(); }}><Text>{t('common:actions.retry')}</Text></Button>
      ) : null}
      {open && uri ? (
        <Modal visible transparent animationType="fade" onRequestClose={close}>
          <View className="flex-1 justify-center bg-black/90 px-4 py-10" accessibilityViewIsModal>
            <CancelButton className="self-end" aria-label={t('chat:closePreview')} onPress={close} />
            <Image source={{ uri }} accessibilityLabel={name} className="w-full flex-1" resizeMode="contain" />
            <View className="items-center">
              <MessageAttachment message={message} name={name} color="text-white" label={t('chat:downloadAttachment', { name })} />
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

function MessageAttachment({ message, name, color, label, onLongPress }: {
  message: ChatMessage;
  name: string;
  color: string;
  label: string;
  onLongPress?: () => void;
}) {
  const { t } = useTranslation();
  const [downloadError, setDownloadError] = useState(false);
  const getDownload = async () => {
    setDownloadError(false);
    try {
      const url = await attachmentUrl(message, name);
      if (Platform.OS === 'web') {
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.click();
      } else {
        await Linking.openURL(url);
      }
    } catch {
      setDownloadError(true);
    }
  };
  return (
    <View className="gap-1">
      <SwipePressable accessibilityRole="button" accessibilityLabel={label} onLongPress={onLongPress} onPress={() => void getDownload()}>
        <Text className={cn(color, 'underline web:[overflow-wrap:anywhere]')}>{name}</Text>
      </SwipePressable>
      {downloadError ? <Text role="alert" className={color}>{t('errors:generic')}</Text> : null}
    </View>
  );
}
