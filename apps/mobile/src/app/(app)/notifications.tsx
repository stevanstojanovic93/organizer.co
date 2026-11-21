import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Button, Card, cn, Text } from '@organizer/ui';
import { LoadingScreen } from '@/components/loading-screen';
import { MainScreen } from '@/components/main-screen';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { notificationSubject, notificationTarget, useMarkNotificationsRead, useNotifications } from '@/lib/notifications';

export default function Inbox() {
  const { t } = useTranslation(['settings', 'notifications', 'errors']);
  const notifications = useNotifications();
  const markRead = useMarkNotificationsRead();

  if (notifications.isLoading) return <LoadingScreen />;
  const items = notifications.data ?? [];
  const unread = items.some((n) => !n.read_at);

  return (
    <MainScreen
      title={t('settings:inbox.title')}
      refreshing={notifications.isRefetching}
      onRefresh={() => void notifications.refetch()}
      action={
        unread ? (
          <Button size="sm" variant="outline" onPress={() => markRead.mutate(undefined)} loading={markRead.isPending}>
            <Text>{t('settings:inbox.markAllRead')}</Text>
          </Button>
        ) : undefined
      }
    >
      {notifications.error ? <Text role="alert">{t(errorMessageKey(notifications.error))}</Text> : null}
      {!notifications.error && items.length === 0 ? (
        <Card><Text variant="muted">{t('settings:inbox.empty')}</Text></Card>
      ) : null}
      <View className="gap-2">
        {items.map((n) => {
          const target = notificationTarget(n);
          return (
            <Pressable
              key={n.id}
              role={target ? 'link' : undefined}
              onPress={() => {
                if (!n.read_at) markRead.mutate([n.id]);
                if (target) router.push(target as never);
              }}
              className="rounded-xl active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring"
            >
              <Card className={cn(!n.read_at && 'border-primary')}>
                <View className="flex-row items-start gap-2">
                  {!n.read_at ? <View className="mt-2 h-2 w-2 rounded-full bg-primary" /> : null}
                  <View className="flex-1 gap-1">
                    <Text role="heading" className="font-semibold">{t(`notifications:${n.type}.title`, { defaultValue: n.type })}</Text>
                    <Text variant="muted" wrapLongWords>{notificationSubject(n) ?? t(`notifications:${n.type}.body`, { defaultValue: '' })}</Text>
                    <Text variant="muted" className="text-xs">
                      {formatDateTime(n.created_at)}
                    </Text>
                  </View>
                </View>
              </Card>
            </Pressable>
          );
        })}
      </View>
    </MainScreen>
  );
}
