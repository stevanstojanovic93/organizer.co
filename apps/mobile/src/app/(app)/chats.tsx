import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { CalendarDays, Users } from 'lucide-react-native';

import { Button, Card, cn, palette, Text } from '@organizer/ui';
import { MainScreen } from '@/components/main-screen';
import { LoadingScreen } from '@/components/loading-screen';
import { useMarkConversationRead, useMyConversations } from '@/lib/chat';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { useTheme } from '@/providers/theme-provider';

export default function ChatsScreen() {
  const { t } = useTranslation(['chat', 'common', 'errors', 'settings']);
  const { scheme } = useTheme();
  const conversations = useMyConversations();
  const markRead = useMarkConversationRead();
  const [selecting, setSelecting] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rows = conversations.data?.pages.flatMap((page) => page.items) ?? [];
  const items = [...new Map(rows.map((chat) => [chat.id, chat])).values()];

  const selected = items.find((chat) => chat.id === selectedId && chat.unread);
  const selectedMessageId = selected?.lastMessage?.id;
  return (
    <MainScreen
      toolbar={items.some((chat) => chat.unread && chat.lastMessage) || selecting ? (
        <View className="flex-row flex-wrap gap-2 pb-2">
          <Button size="sm" variant="outline" disabled={markRead.isPending} onPress={() => {
            setSelecting(!selecting);
            setSelectedId(null);
          }}>
            <Text>{t(selecting ? 'common:actions.cancel' : 'chat:list.select')}</Text>
          </Button>
          {selected && selectedMessageId ? (
            <Button size="sm" variant="outline" loading={markRead.isPending}
              onPress={() => markRead.mutate({ id: selected.id, messageId: selectedMessageId }, {
                onSuccess: () => { setSelecting(false); setSelectedId(null); },
              })}>
              <Text>{t('settings:inbox.markRead')}</Text>
            </Button>
          ) : null}
        </View>
      ) : undefined}
      title={t('common:nav.chats')} onRefresh={() => void conversations.refetch()} refreshing={conversations.isRefetching}>
      {conversations.isLoading ? <LoadingScreen /> : null}
      {markRead.error ? <Text role="alert">{t(errorMessageKey(markRead.error))}</Text> : null}
      {conversations.error ? <Text role="alert">{t(errorMessageKey(conversations.error))}</Text> : null}
      {conversations.isSuccess && items.length === 0 && !conversations.hasNextPage ? (
        <Card><Text variant="muted">{t('chat:list.empty')}</Text></Card>
      ) : null}
      <View className="gap-2">
        {items.map((chat) => {
          const group = chat.kind === 'tribe';
          const Icon = group ? Users : CalendarDays;
          const kind = t(group ? 'chat:list.group' : 'chat:list.activity');
          const preview = chat.lastMessage
            ? chat.lastMessage.deleted_at ? t('chat:deleted') : chat.lastMessage.body
            : t('chat:list.noMessages');
          const label = [chat.title, kind, chat.unread ? t('chat:list.unread') : null].filter(Boolean).join(', ');
          const card = (
            <Card className={cn('flex-row items-center gap-3', chat.unread && 'border-primary', selecting && selectedId === chat.id && 'bg-accent')}>
              <View className="h-11 w-11 items-center justify-center rounded-xl bg-muted">
                <Icon size={19} color={palette[scheme].foreground} />
              </View>
              <View className="min-w-0 flex-1 gap-1">
                <View className="flex-row items-start gap-2">
                  <Text wrapLongWords className={cn('min-w-0 flex-1', chat.unread && 'font-bold')}>{chat.title}</Text>
                  {chat.lastMessageAt ? (
                    <Text variant="muted" className="text-xs">{formatDateTime(chat.lastMessageAt)}</Text>
                  ) : null}
                </View>
                <Text variant="muted" numberOfLines={1}>{preview}</Text>
              </View>
              {chat.unread ? <View className="h-2 w-2 rounded-full bg-primary" /> : null}
            </Card>
          );
          const className = 'rounded-xl active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring';
          if (selecting) {
            const disabled = !chat.unread || !chat.lastMessage || markRead.isPending;
            return (
              <Pressable key={chat.id} role="radio" aria-label={label} className={className} disabled={disabled}
                accessibilityState={{ checked: selectedId === chat.id, disabled }}
                onPress={() => setSelectedId(selectedId === chat.id ? null : chat.id)}>
                {card}
              </Pressable>
            );
          }
          return (
            <Link key={chat.id} href={{ pathname: '/(app)/chat/[kind]/[id]', params: { kind: chat.kind, id: chat.subjectId } }} asChild>
              <Pressable aria-label={label} className={className}>{card}</Pressable>
            </Link>
          );
        })}
      </View>
      {conversations.hasNextPage ? (
        <Button variant="outline" onPress={() => void conversations.fetchNextPage()} loading={conversations.isFetchingNextPage} disabled={conversations.isRefetching}>
          <Text>{t('chat:list.showMore')}</Text>
        </Button>
      ) : null}
    </MainScreen>
  );
}
