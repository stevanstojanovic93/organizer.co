import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Button, Card, cn, Text } from '@organizer/ui';
import { ConfirmButton } from '@/components/confirm-button';
import { LoadingScreen } from '@/components/loading-screen';
import { MainScreen } from '@/components/main-screen';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { groupNotifications, notificationBadge } from '@/lib/notification-groups';
import { membershipNotification, notificationSubject, notificationTarget, useDeleteNotification, useMarkNotificationsRead, useNotifications } from '@/lib/notifications';

export default function Inbox() {
  const { t } = useTranslation(['settings', 'notifications', 'chat', 'errors', 'common']);
  const notifications = useNotifications();
  const markRead = useMarkNotificationsRead();
  const remove = useDeleteNotification();
  const [selecting, setSelecting] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  if (notifications.isLoading) return <LoadingScreen />;
  const items = groupNotifications(notifications.data ?? []);
  const selected = items.find((item) => item.key === selectedKey);
  const selection = selected
    ? selected.chat
      ? { chat: selected.chat, through: selected.latest.created_at }
      : { id: selected.latest.id, through: selected.latest.created_at }
    : null;
  const pending = markRead.isPending || remove.isPending;
  const unread = items.some((item) => item.unreadCount > 0);

  return (
    <MainScreen
      title={t('settings:inbox.title')}
      refreshing={notifications.isRefetching}
      onRefresh={() => void notifications.refetch()}
      toolbar={items.length ? (
        <View className="flex-row flex-wrap items-start gap-2 pb-2">
          <Button size="sm" variant="outline" disabled={pending} onPress={() => {
            setSelecting(!selecting);
            setSelectedKey(null);
          }}>
            <Text>{t(selecting ? 'common:actions.cancel' : 'settings:inbox.select')}</Text>
          </Button>
          {selecting && selection ? (
            <>
              {selected?.unreadCount ? (
                <Button size="sm" variant="outline" disabled={pending} onPress={() => markRead.mutate(selection)}>
                  <Text>{t('settings:inbox.markRead')}</Text>
                </Button>
              ) : null}
              <ConfirmButton key={selectedKey} size="sm" loading={remove.isPending} disabled={pending}
                onConfirm={() => remove.mutate(selection, { onSuccess: () => setSelectedKey(null) })}>
                <Text>{t('common:actions.delete')}</Text>
              </ConfirmButton>
            </>
          ) : !selecting && unread ? (
            <Button size="sm" variant="outline" onPress={() => markRead.mutate(undefined)} loading={markRead.isPending}>
              <Text>{t('settings:inbox.markAllRead')}</Text>
            </Button>
          ) : null}
        </View>
      ) : undefined}
    >
      {markRead.error || remove.error ? <Text role="alert">{t(errorMessageKey(markRead.error ?? remove.error))}</Text> : null}
      {notifications.error ? <Text role="alert">{t(errorMessageKey(notifications.error))}</Text> : null}
      {!notifications.error && items.length === 0 ? (
        <Card><Text variant="muted">{t('settings:inbox.empty')}</Text></Card>
      ) : null}
      <View className="gap-2">
        {items.map(({ key, latest: n, chat, unreadCount }) => {
          const target = notificationTarget(n);
          const subject = notificationSubject(n);
          const membership = membershipNotification(n);
          const title = membership
            ? t(`notifications:${n.type}.namedTitle`, { subject_name: membership.subjectName })
            : t(`notifications:${n.type}.title`, { defaultValue: n.type });
          const payload = (n.payload ?? {}) as Record<string, unknown>;
          const body = t(`notifications:${n.type}.body`, {
            defaultValue: '',
            subject_name: typeof payload.subject_name === 'string' ? payload.subject_name : '',
          });
          return (
            <Pressable
              key={key}
              role={selecting ? 'radio' : target ? 'link' : undefined}
              accessibilityState={selecting ? { checked: selectedKey === key } : undefined}
              onPress={() => {
                if (selecting) {
                  if (!pending) setSelectedKey(selectedKey === key ? null : key);
                  return;
                }
                if (unreadCount) markRead.mutate(chat ? { chat, through: n.created_at } : { id: n.id, through: n.created_at });
                if (target) router.push(target as never);
              }}
              className="rounded-xl active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring"
            >
              <Card className={cn(unreadCount > 0 && 'border-primary', selecting && selectedKey === key && 'border-primary bg-accent')}>
                <View className="flex-row items-start gap-2">
                  {!chat && unreadCount > 0 ? <View className="mt-2 h-2 w-2 rounded-full bg-primary" /> : null}
                  <View className="min-w-0 flex-1 gap-1">
                    <Text role="heading" className="font-semibold" wrapLongWords>{chat ? subject ?? title : title}</Text>
                    <Text variant="muted" wrapLongWords>
                      {chat ? t(chat.kind === 'activity' ? 'chat:list.activity' : 'chat:list.group') : membership?.names.length ? membership.names.join(', ') : subject ?? body}
                    </Text>
                    <Text variant="muted" className="text-xs">
                      {formatDateTime(n.created_at)}
                    </Text>
                  </View>
                  {chat && unreadCount > 0 ? (
                    <View className="min-w-7 items-center rounded-full bg-primary px-2 py-1">
                      <Text variant="small" className="text-primary-foreground" accessibilityLabel={t('settings:inbox.unreadCount', { count: unreadCount })}>
                        {notificationBadge(unreadCount)}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </Card>
            </Pressable>
          );
        })}
      </View>
    </MainScreen>
  );
}
