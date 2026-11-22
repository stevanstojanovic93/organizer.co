import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Image, Linking, Platform, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { cn, Text } from '@organizer/ui';
import { attachmentPath, chatAttachmentBucket } from '@/lib/chat-attachments';
import { messageLinks } from '@/lib/chat-links';
import type { ChatMessage } from '@/lib/chat';
import { supabase } from '@/lib/supabase';

export function ChatMessageContent({ message, mine }: { message: ChatMessage; mine: boolean }) {
  const { t } = useTranslation();
  const { attachment_name: name, attachment_type: type, body, link_preview: preview } = message;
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
            ? <Text key={index} role="link" className={cn(color, 'underline')} onPress={() => void Linking.openURL(url).catch(() => undefined)}>{text}</Text>
            : text)}
        </Text>
      ) : null}
      {firstUrl && typeof metadata?.title === 'string' ? (
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(firstUrl).catch(() => undefined)}
          className="gap-1 rounded-lg border border-border bg-card px-3 py-2">
          {typeof metadata.site === 'string' ? <Text variant="muted" className="text-xs" numberOfLines={1}>{metadata.site}</Text> : null}
          <Text className="font-semibold" numberOfLines={2}>{metadata.title}</Text>
          {typeof metadata.description === 'string' ? <Text variant="muted" numberOfLines={3}>{metadata.description}</Text> : null}
        </Pressable>
      ) : null}
      {name ? <MessageAttachment message={message} name={name} photo={type === 'image/jpeg'} color={color} label={t('chat:downloadAttachment', { name })} /> : null}
    </View>
  );
}

function MessageAttachment({ message, name, photo, color, label }: {
  message: ChatMessage;
  name: string;
  photo: boolean;
  color: string;
  label: string;
}) {
  const { t } = useTranslation();
  const [downloadError, setDownloadError] = useState(false);
  const path = attachmentPath(message.author_id, message.conversation_id, message.id);
  const requestUrl = async (downloadName?: string) => {
    const { data, error } = await supabase.storage.from(chatAttachmentBucket)
      .createSignedUrl(path, 300, downloadName ? { download: downloadName } : undefined);
    if (error) throw error;
    return data.signedUrl;
  };
  const photoUrl = useQuery({
    queryKey: ['chat-attachment-photo', path],
    enabled: photo,
    queryFn: () => requestUrl(),
    staleTime: 240_000,
  });
  const getDownload = async () => {
    setDownloadError(false);
    try {
      const url = await requestUrl(name);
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
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => void getDownload()}>
        {photoUrl.data ? <Image source={{ uri: photoUrl.data }} accessibilityLabel={name} resizeMode="contain"
          style={{ width: 200, maxWidth: '100%', height: 150 }} /> : null}
        <Text className={cn(color, 'underline web:[overflow-wrap:anywhere]')}>{name}</Text>
      </Pressable>
      {downloadError ? <Text role="alert" className={color}>{t('errors:generic')}</Text> : null}
    </View>
  );
}
