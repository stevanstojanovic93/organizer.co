import { Pressable, View } from 'react-native';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { CalendarDays, Users } from 'lucide-react-native';

import { Button, Card, cn, palette, Text } from '@organizer/ui';
import { MainScreen } from '@/components/main-screen';
import { LoadingScreen } from '@/components/loading-screen';
import { useMyConversations } from '@/lib/chat';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { useTheme } from '@/providers/theme-provider';

export default function ChatsScreen() {
  const { t } = useTranslation(['chat', 'common', 'errors']);
  const { scheme } = useTheme();
  const conversations = useMyConversations();
  const rows = conversations.data?.pages.flatMap((page) => page.items) ?? [];
  const items = [...new Map(rows.map((chat) => [chat.id, chat])).values()];

  return (
    <MainScreen title={t('common:nav.chats')} onRefresh={() => void conversations.refetch()} refreshing={conversations.isRefetching}>
      {conversations.isLoading ? <LoadingScreen /> : null}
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
          return (
            <Link key={chat.id} href={{ pathname: '/(app)/chat/[kind]/[id]', params: { kind: chat.kind, id: chat.subjectId } }} asChild>
              <Pressable
                aria-label={[chat.title, kind, chat.unread ? t('chat:list.unread') : null].filter(Boolean).join(', ')}
                className="rounded-xl active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring"
              >
                <Card className={cn('flex-row items-center gap-3', chat.unread && 'border-primary')}>
                  <View className="h-11 w-11 items-center justify-center rounded-xl bg-muted">
                    <Icon size={19} color={palette[scheme].foreground} />
                  </View>
                  <View className="min-w-0 flex-1 gap-1">
                    <View className="flex-row items-start gap-2">
                      <Text numberOfLines={1} className={cn('min-w-0 flex-1', chat.unread && 'font-bold')}>{chat.title}</Text>
                      {chat.lastMessageAt ? (
                        <Text variant="muted" className="text-xs">{formatDateTime(chat.lastMessageAt)}</Text>
                      ) : null}
                    </View>
                    <Text variant="muted" numberOfLines={1}>{preview}</Text>
                  </View>
                  {chat.unread ? <View className="h-2 w-2 rounded-full bg-primary" /> : null}
                </Card>
              </Pressable>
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
