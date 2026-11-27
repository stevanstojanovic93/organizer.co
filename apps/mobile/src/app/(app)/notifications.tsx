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
import { SubjectThumbnail } from '@/components/subject-thumbnail';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { membershipNotification, notificationCoverSubject, notificationSubject, notificationTarget, useDeleteNotification, useMarkNotificationsRead, useNotificationCovers, useNotifications, type NotificationSelection, type Notification } from '@/lib/notifications';

const selectNotification = (notification: Notification): NotificationSelection =>
  ({ id: notification.id, through: notification.created_at });

export default function Inbox() {
  const { t } = useTranslation(['settings', 'notifications', 'errors', 'common']);
  const notifications = useNotifications();
  const markRead = useMarkNotificationsRead();
  const remove = useDeleteNotification();
  const [selecting, setSelecting] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);

  const items = notifications.data ?? [];
  const covers = useNotificationCovers(items);
  if (notifications.isLoading) return <LoadingScreen />;
  const allSelected = items.length > 0 && items.every(({ id }) => selectedKeys.includes(id));
  const selected = items.filter(({ id }) => selectedKeys.includes(id));
  const selectedUnread = selected.filter(({ read_at }) => !read_at);
  const pending = markRead.isPending || remove.isPending;

  const toggleSelection = () => {
    setSelecting(!selecting);
    setSelectedKeys([]);
  };

  return (
    <MainScreen
      title={t('settings:inbox.title')}
      refreshing={notifications.isRefetching}
      onRefresh={() => {
        void notifications.refetch();
        void covers.refetch();
      }}
      toolbar={items.length ? (
        <View className="flex-row flex-wrap items-start gap-2 pb-2">
          <Button size="sm" variant="outline" disabled={pending} onPress={toggleSelection}>
            <Text>{t(selecting ? 'common:actions.cancel' : 'settings:inbox.select')}</Text>
          </Button>
          {selecting ? (
            <>
              <Button size="sm" variant="outline" disabled={pending}
                onPress={() => setSelectedKeys(allSelected ? [] : items.map(({ id }) => id))}>
                <Text>{t(allSelected ? 'settings:inbox.clearSelection' : 'settings:inbox.selectAll')}</Text>
              </Button>
              <Button size="sm" variant="outline" loading={markRead.isPending} disabled={!selectedUnread.length || pending}
                onPress={() => markRead.mutate(selectedUnread.map(selectNotification), { onSuccess: toggleSelection })}>
                <Text>{t('settings:inbox.markRead')}</Text>
              </Button>
              <ConfirmButton size="sm" disabled={!selected.length || pending} loading={remove.isPending}
                onConfirm={() => remove.mutate(selected.map(selectNotification), { onSuccess: toggleSelection })}>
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
        {items.map((n) => {
          const key = n.id;
          const unread = !n.read_at;
          const target = notificationTarget(n);
          const subject = notificationSubject(n);
          const coverSubject = notificationCoverSubject(n);
          const membership = membershipNotification(n);
          const title = membership
            ? t(`notifications:${n.type}.namedTitle`, { subject_name: membership.subjectName })
            : t(`notifications:${n.type}.title`, { defaultValue: n.type });
          const payload = (n.payload ?? {}) as Record<string, unknown>;
          const body = t(`notifications:${n.type}.body`, {
            defaultValue: '',
            subject_name: typeof payload.subject_name === 'string' ? payload.subject_name : '',
            activity_title: typeof payload.activity_title === 'string' ? payload.activity_title : '',
            minutes: typeof payload.minutes === 'number' ? payload.minutes : 5,
          });
          const checked = selectedKeys.includes(key);
          const selection = selectNotification(n);
          const row = (
            <SwipePressable
              role={selecting ? 'checkbox' : target ? 'link' : undefined}
              aria-checked={selecting ? checked : undefined}
              onPress={() => {
                if (selecting) {
                  if (!pending) setSelectedKeys((keys) => keys.includes(key) ? keys.filter((item) => item !== key) : [...keys, key]);
                  return;
                }
                if (unread) markRead.mutate([selection]);
                if (target) router.push(target as never);
              }}
              className="rounded-lg active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring"
            >
              <Card className={cn(unread && 'border-primary', selecting && checked && 'border-primary bg-accent')}>
                <View className="flex-row items-start gap-2">
                  {!selecting && unread
                    ? <View className="mt-2 h-2 w-2 rounded-full bg-primary" /> : null}
                  {coverSubject ? (
                    <SubjectThumbnail
                      kind={coverSubject.kind}
                      coverPath={covers.data?.get(`${coverSubject.kind}:${coverSubject.id}`)}
                    />
                  ) : null}
                  <View className="min-w-0 flex-1 gap-1">
                    <Text role="heading" className="font-semibold" wrapLongWords>{title}</Text>
                    <Text variant="muted" wrapLongWords>
                      {membership?.names.length ? membership.names.join(', ') : subject ?? body}
                    </Text>
                    <Text variant="muted" className="text-xs">
                      {formatDateTime(n.created_at)}
                    </Text>
                  </View>
                  {selecting ? <View className="self-center"><SelectionCheckbox checked={checked} /></View> : null}
                </View>
              </Card>
            </SwipePressable>
          );
          return selecting ? <View key={key}>{row}</View> : (
            <SwipeActions key={key} busy={pending} actions={[
              ...(unread ? [{ label: t('settings:inbox.markRead'), run: () => markRead.mutate([selection]) }] : []),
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
