import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { CalendarDays, Users } from 'lucide-react-native';

import { Button, Card, cn, palette, Text } from '@organizer/ui';
import { MainScreen } from '@/components/main-screen';
import { SwipeActions, SwipePressable } from '@/components/swipe-actions';
import { SelectionCheckbox } from '@/components/selection-checkbox';
import { LoadingScreen } from '@/components/loading-screen';
import { useDismissConversation, useMarkConversationRead, useMyConversations } from '@/lib/chat';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { useTheme } from '@/providers/theme-provider';

export default function ChatsScreen() {
  const { t } = useTranslation(['chat', 'common', 'errors', 'settings']);
  const { scheme } = useTheme();
  const conversations = useMyConversations();
  const dismiss = useDismissConversation();
  const markRead = useMarkConversationRead();
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const rows = conversations.data?.pages.flatMap((page) => page.items) ?? [];
  const items = [...new Map(rows.map((chat) => [chat.id, chat])).values()];

  const unread = items.flatMap((chat) => chat.unread && chat.lastMessage
    ? [{ id: chat.id, messageId: chat.lastMessage.id }] : []);
  const selected = unread.filter(({ id }) => selectedIds.includes(id));
  const allSelected = unread.length > 0 && selected.length === unread.length;
  const toggleSelection = () => {
    setSelecting(!selecting);
    setSelectedIds([]);
  };
  return (
    <MainScreen
      toolbar={unread.length || selecting ? (
        <View className="flex-row flex-wrap gap-2 pb-2">
          <Button size="sm" variant="outline" disabled={markRead.isPending} onPress={toggleSelection}>
            <Text>{t(selecting ? 'common:actions.cancel' : 'chat:list.select')}</Text>
          </Button>
          {selecting ? (
            <>
              <Button size="sm" variant="outline" disabled={markRead.isPending || !unread.length}
                onPress={() => setSelectedIds(allSelected ? [] : unread.map(({ id }) => id))}>
                <Text>{t(allSelected ? 'settings:inbox.clearSelection' : 'settings:inbox.selectAll')}</Text>
              </Button>
              <Button size="sm" variant="outline" loading={markRead.isPending} disabled={!selected.length || markRead.isPending}
                onPress={() => markRead.mutate(selected, { onSuccess: toggleSelection })}>
                <Text>{t('settings:inbox.markRead')}</Text>
              </Button>
            </>
          ) : null}
        </View>
      ) : undefined}
      title={t('common:nav.chats')} onRefresh={() => void conversations.refetch()} refreshing={conversations.isRefetching}>
      {conversations.isLoading ? <LoadingScreen /> : null}
      {markRead.error || dismiss.error ? <Text role="alert">{t(errorMessageKey(markRead.error ?? dismiss.error))}</Text> : null}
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
          const checked = selectedIds.includes(chat.id);
          const card = (
            <Card className={cn('flex-row items-center gap-3', chat.unread && 'border-primary', selecting && checked && 'bg-accent')}>
              {selecting && chat.unread && chat.lastMessage ? <SelectionCheckbox checked={checked} /> : null}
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
              <Pressable key={chat.id} role="checkbox" aria-label={label} className={className} disabled={disabled}
                aria-checked={checked}
                onPress={() => setSelectedIds((ids) => ids.includes(chat.id) ? ids.filter((id) => id !== chat.id) : [...ids, chat.id])}>
                {card}
              </Pressable>
            );
          }
          return (
            <SwipeActions key={chat.id} direction="right" busy={dismiss.isPending} actions={[{
              label: t('common:actions.delete'),
              destructive: true,
              run: () => dismiss.mutate({ id: chat.id, through: chat.lastMessageAt }),
            }]}>
              <SwipePressable role="link" aria-label={label} className={className}
                onPress={() => router.push({ pathname: '/(app)/chat/[kind]/[id]', params: { kind: chat.kind, id: chat.subjectId } })}>
                {card}
              </SwipePressable>
            </SwipeActions>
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
