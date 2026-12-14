import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Check, CheckCheck, ListChecks, MailCheck, Minus, Trash2, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { Button, Card, cn, palette, Text } from '@organizer/ui';
import { BottomActionBar } from '@/components/bottom-action-bar';
import { SelectionCheckbox } from '@/components/selection-checkbox';
import { SwipeActions, SwipePressable } from '@/components/swipe-actions';
import { ConfirmButton } from '@/components/confirm-button';
import { LoadingScreen } from '@/components/loading-screen';
import { MainScreen } from '@/components/main-screen';
import { SubjectThumbnail } from '@/components/subject-thumbnail';
import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAcceptInvitation } from '@/lib/admin';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { membershipNotification, notificationCoverSubject, notificationSubject, notificationTarget, useDeleteNotification, useMarkNotificationsRead, useNotificationCovers, useNotifications, type NotificationSelection, type Notification } from '@/lib/notifications';

import { useTheme } from '@/providers/theme-provider';

const selectNotification = (notification: Notification): NotificationSelection =>
  ({ id: notification.id, through: notification.created_at });

export default function Inbox() {
  const { t } = useTranslation(['settings', 'notifications', 'errors', 'common']);
  const { scheme } = useTheme();
  const colors = palette[scheme];
  const notifications = useNotifications();
  const markRead = useMarkNotificationsRead();
  const remove = useDeleteNotification();
  const accept = useAcceptInvitation();
  const decline = useMutation({
    mutationFn: async (token: string) => {
      const { error } = await supabase.rpc('decline_organization_invitation', { p_token: token });
      if (error) throw error;
    },
  });
  const [selecting, setSelecting] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);

  const items = notifications.data ?? [];
  const covers = useNotificationCovers(items);
  if (notifications.isLoading) return <LoadingScreen />;
  const allSelected = items.length > 0 && items.every(({ id }) => selectedKeys.includes(id));
  const selected = items.filter(({ id }) => selectedKeys.includes(id));
  const pending = markRead.isPending || remove.isPending || accept.isPending || decline.isPending;

  const toggleSelection = () => {
    setSelecting(!selecting);
    setSelectedKeys([]);
  };

  return (
    <MainScreen
      back
      title={selecting ? t('settings:inbox.selectedCount', { count: selected.length }) : t('settings:inbox.title')}
      showProfile={!selecting}
      refreshing={notifications.isRefetching}
      onRefresh={() => {
        void notifications.refetch();
        void covers.refetch();
      }}
      compactAction={selecting ? (
        <View className="flex-row items-center gap-1">
          <Button size="icon" disabled={!items.length || pending}
            aria-label={t(allSelected ? 'settings:inbox.clearSelection' : 'settings:inbox.selectAll')}
            onPress={() => setSelectedKeys(allSelected ? [] : items.map(({ id }) => id))}>
            {allSelected
              ? <Minus size={18} color={colors.primaryForeground} aria-hidden />
              : <CheckCheck size={18} color={colors.primaryForeground} aria-hidden />}
          </Button>
          <Button size="icon" variant="outline" className="rounded-full" disabled={pending}
            aria-label={t('common:actions.cancel')} onPress={toggleSelection}>
            <X size={20} color={colors.foreground} />
          </Button>
        </View>
      ) : items.length ? (
        <Button size="icon" disabled={pending} aria-label={t('settings:inbox.select')} onPress={toggleSelection}>
          <ListChecks size={18} color={colors.primaryForeground} aria-hidden />
        </Button>
      ) : undefined}
      footer={selecting ? (
        <BottomActionBar>
          <ConfirmButton size="sm" triggerClassName="grow" disabled={!selected.length || pending} loading={remove.isPending}
            onConfirm={() => remove.mutate(selected.map(selectNotification), { onSuccess: toggleSelection })}>
            <Trash2 size={18} color={colors.destructive} />
            <Text>{t('settings:inbox.deleteSelected')}</Text>
          </ConfirmButton>
          <Button size="sm" className="grow" loading={markRead.isPending} disabled={!selected.length || pending}
            onPress={() => markRead.mutate(selected.map(selectNotification), { onSuccess: toggleSelection })}>
            <MailCheck size={18} color={colors.primaryForeground} />
            <Text>{t('settings:inbox.markRead')}</Text>
          </Button>
        </BottomActionBar>
      ) : undefined}
    >
      {markRead.error || remove.error || accept.error || decline.error ? <Text role="alert">{t(errorMessageKey(markRead.error ?? remove.error ?? accept.error ?? decline.error))}</Text> : null}
      {notifications.error ? <Text role="alert">{t(errorMessageKey(notifications.error))}</Text> : null}
      {!notifications.error && items.length === 0 ? (
        <Card><Text variant="muted">{t('settings:inbox.empty')}</Text></Card>
      ) : null}
      <View className="gap-4">
        {items.map((n) => {
          const key = n.id;
          const unread = !n.read_at;
          const target = notificationTarget(n);
          const subject = notificationSubject(n);
          const coverSubject = notificationCoverSubject(n);
          const membership = membershipNotification(n);
          const payload = (n.payload ?? {}) as Record<string, unknown>;
          const inviteToken = n.type === 'organization_invitation' && typeof payload.invite_token === 'string'
            ? payload.invite_token : undefined;
          const subjectName = typeof payload.subject_name === 'string' ? payload.subject_name : '';
          const title = inviteToken
            ? t('notifications:organization_invitation.title', { subject_name: subjectName })
            : membership
            ? t(`notifications:${n.type}.namedTitle`, { subject_name: membership.subjectName })
            : t(`notifications:${n.type}.title`, { defaultValue: n.type, subject_name: payload.subject_name });
          const body = t(`notifications:${n.type}.body`, {
            defaultValue: '',
            subject_name: typeof payload.subject_name === 'string' ? payload.subject_name : '',
            actor_name: typeof payload.actor_name === 'string' ? payload.actor_name : '',
            client_name: typeof payload.client_name === 'string' ? payload.client_name : '',
            credits: typeof payload.credits === 'number' ? payload.credits : 0,
            activity_title: typeof payload.activity_title === 'string' ? payload.activity_title : '',
            minutes: typeof payload.minutes === 'number' ? payload.minutes : 5,
          });
          const checked = selectedKeys.includes(key);
          const selection = selectNotification(n);
          if (inviteToken && !selecting) {
            return (
              <Card key={key} className={cn(unread && 'border-primary')}>
                <View className="flex-row items-start gap-2">
                  {unread && <View className="mt-2 h-2 w-2 rounded-full bg-primary" />}
                  <View className="min-w-0 flex-1 gap-1">
                    <Text role="heading" className="font-semibold" wrapLongWords>{title}</Text>
                    <Text variant="muted" className="text-xs">{formatDateTime(n.created_at)}</Text>
                  </View>
                  <Button size="icon" variant="outline" disabled={pending}
                    aria-label={t('settings:invite.dismiss')} onPress={() => decline.mutate(inviteToken, {
                      onSuccess: () => remove.mutate([selection]),
                    })}>
                    <X size={18} color={colors.foreground} />
                  </Button>
                  <Button size="icon" disabled={pending} loading={accept.isPending && accept.variables === inviteToken}
                    aria-label={t('settings:invite.accept')} onPress={() => accept.mutate(inviteToken, {
                      onSuccess: () => remove.mutate([selection]),
                    })}>
                    <Check size={18} color={colors.primaryForeground} />
                  </Button>
                </View>
              </Card>
            );
          }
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
              <Card className={cn(unread && 'border-primary', selecting && checked && 'border-primary bg-feature')}>
                <View className="flex-row items-start gap-2">
                  {!selecting && unread
                    ? <View className="mt-2 h-2 w-2 rounded-full bg-primary" /> : null}
                  {coverSubject ? (
                    <SubjectThumbnail
                      kind={coverSubject.kind}
                      coverPath={covers.data?.get(`${coverSubject.kind}:${coverSubject.id}`)}
                      className="rounded-full"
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
