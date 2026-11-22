import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Button, Card, cn, Text } from '@organizer/ui';
import { SelectionCheckbox } from '@/components/selection-checkbox';
import { SwipeActions, SwipePressable } from '@/components/swipe-actions';
import { ConfirmButton } from '@/components/confirm-button';
import { LoadingScreen } from '@/components/loading-screen';
import { MainScreen } from '@/components/main-screen';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { groupNotifications, notificationBadge } from '@/lib/notification-groups';
import { membershipNotification, notificationSubject, notificationTarget, useDeleteNotification, useMarkNotificationsRead, useNotifications, type NotificationSelection, type Notification } from '@/lib/notifications';

const selectNotification = (latest: Notification, chat: ReturnType<typeof groupNotifications>[number]['chat']): NotificationSelection =>
  chat ? { chat, through: latest.created_at } : { id: latest.id, through: latest.created_at };

export default function Inbox() {
  const { t } = useTranslation(['settings', 'notifications', 'chat', 'errors', 'common']);
  const notifications = useNotifications();
  const markRead = useMarkNotificationsRead();
  const remove = useDeleteNotification();
  const [selecting, setSelecting] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);

  if (notifications.isLoading) return <LoadingScreen />;
  const items = groupNotifications(notifications.data ?? []);
  const allSelected = items.length > 0 && items.every(({ key }) => selectedKeys.includes(key));
  const selected = items.filter(({ key }) => selectedKeys.includes(key));
  const selectedUnread = selected.filter(({ unreadCount }) => unreadCount > 0);
  const pending = markRead.isPending || remove.isPending;

  const toggleSelection = () => {
    setSelecting(!selecting);
    setSelectedKeys([]);
  };

  return (
    <MainScreen
      title={t('settings:inbox.title')}
      refreshing={notifications.isRefetching}
      onRefresh={() => void notifications.refetch()}
      toolbar={items.length ? (
        <View className="flex-row flex-wrap items-start gap-2 pb-2">
          <Button size="sm" variant="outline" disabled={pending} onPress={toggleSelection}>
            <Text>{t(selecting ? 'common:actions.cancel' : 'settings:inbox.select')}</Text>
          </Button>
          {selecting ? (
            <>
              <Button size="sm" variant="outline" disabled={pending}
                onPress={() => setSelectedKeys(allSelected ? [] : items.map(({ key }) => key))}>
                <Text>{t(allSelected ? 'settings:inbox.clearSelection' : 'settings:inbox.selectAll')}</Text>
              </Button>
              <Button size="sm" variant="outline" loading={markRead.isPending} disabled={!selectedUnread.length || pending}
                onPress={() => markRead.mutate(selectedUnread.map(({ chat, latest }) => selectNotification(latest, chat)), { onSuccess: toggleSelection })}>
                <Text>{t('settings:inbox.markRead')}</Text>
              </Button>
              <ConfirmButton size="sm" disabled={!selected.length || pending} loading={remove.isPending}
                onConfirm={() => remove.mutate(selected.map(({ chat, latest }) => selectNotification(latest, chat)), { onSuccess: toggleSelection })}>
                <Text>{t('settings:inbox.deleteSelected')}</Text>
              </ConfirmButton>
            </>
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
          const checked = selectedKeys.includes(key);
          const selection = selectNotification(n, chat);
          const row = (
            <SwipePressable
              role={selecting ? 'checkbox' : target ? 'link' : undefined}
              aria-checked={selecting ? checked : undefined}
              onPress={() => {
                if (selecting) {
                  if (!pending) setSelectedKeys((keys) => keys.includes(key) ? keys.filter((item) => item !== key) : [...keys, key]);
                  return;
                }
                if (unreadCount) markRead.mutate([selection]);
                if (target) router.push(target as never);
              }}
              className="rounded-xl active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring"
            >
              <Card className={cn(unreadCount > 0 && 'border-primary', selecting && checked && 'border-primary bg-accent')}>
                <View className="flex-row items-start gap-2">
                  {!selecting && !chat && unreadCount > 0
                    ? <View className="mt-2 h-2 w-2 rounded-full bg-primary" /> : null}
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
                  {selecting ? <View className="self-center"><SelectionCheckbox checked={checked} /></View> : null}
                </View>
              </Card>
            </SwipePressable>
          );
          return selecting ? <View key={key}>{row}</View> : (
            <SwipeActions key={key} busy={pending} actions={[
              ...(unreadCount ? [{ label: t('settings:inbox.markRead'), run: () => markRead.mutate([selection]) }] : []),
              { label: t('common:actions.delete'), destructive: true, run: () => remove.mutate([selection]) },
            ]}>
              {row}
            </SwipeActions>
          );
        })}
      </View>
    </MainScreen>
  );
}
