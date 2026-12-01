import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Check, Copy, LogOut, MessageCircle, Pencil, Trash2, X } from 'lucide-react-native';

import { savedActivityTypeDefinitions, type Json } from '@organizer/schemas';
import { Badge, Button, Card, CardHeader, CardRows, CardTitle, Input, palette, Text } from '@organizer/ui';
import { ActivityScheduleIndicator } from '@/components/activity-schedule-indicator';
import { BottomActionBar } from '@/components/bottom-action-bar';
import { ConfirmButton } from '@/components/confirm-button';
import { CoverImage } from '@/components/cover-image';
import { nsKey } from '@/components/details-fields';
import { LoadingScreen } from '@/components/loading-screen';
import { SubHeader } from '@/components/main-screen';
import { MemberSelectionMenu } from '@/components/member-selection-menu';
import { PersonRow } from '@/components/person-row';
import { ReportForm } from '@/components/report-form';
import { Screen } from '@/components/screen';
import { UserAvatar } from '@/components/user-avatar';
import { SubjectThumbnail } from '@/components/subject-thumbnail';
import {
  useActivity,
  useActivityParticipationRealtime,
  useAddCoHost,
  useAddOrder,
  useDecideParticipation,
  useDeleteOrder,
  useInvite,
  useJoinActivity,
  useRespondToActivityInvite,
  useLeaveActivity,
  useRemoveActivity,
  useRemoveCoHost,
  useRevokeActivityInvite,
  type ActivityDetail,
} from '@/lib/activities';
import { useReport } from '@/lib/admin';
import { errorMessageKey } from '@/lib/errors';
import { formatActivityTitle, formatDateTime } from '@/lib/format';
import { useMyOrg } from '@/lib/org';
import { useTheme } from '@/providers/theme-provider';

const compactDeleteButtonClass = 'h-8 w-8 !min-h-8 rounded-full';

export default function ActivityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation(['activities', 'activityTypes', 'common', 'errors']);
  const { scheme } = useTheme();
  const query = useActivity(id);
  useActivityParticipationRealtime(id);
  const join = useJoinActivity(id);
  const respondToInvite = useRespondToActivityInvite(id);
  const leave = useLeaveActivity(id);
  const decide = useDecideParticipation(id);
  const remove = useRemoveActivity(id);
  const report = useReport();
  const org = useMyOrg();

  if (query.isLoading) return <LoadingScreen />;
  const data = query.data;
  if (!data) {
    return (
      <Screen header={<SubHeader title={t('activities:detail.title')} showProfile={false} />}>
        <Text>{query.error ? t(errorMessageKey(query.error)) : t('activities:detail.notFound')}</Text>
      </Screen>
    );
  }

  const { activity: a, me } = data;
  const title = formatActivityTitle(a.title, a.starts_at);
  const definition = savedActivityTypeDefinitions.find((d) => d.key === data.typeKey);
  const participants = [...data.participants].sort(
    (first, second) => Number(second.userId === me.userId) - Number(first.userId === me.userId),
  );
  const going = participants.filter((p) => p.status === 'going');
  const waitlisted = participants.filter((p) => p.status === 'waitlisted');
  const requested = participants.filter((p) => p.status === 'requested');
  const mainHost = data.hosts.find((h) => h.role === 'host');
  const closed = a.status === 'cancelled' || a.status === 'completed';
  const canInvite = !closed && (me.isHost || (a.visibility === 'invite' && me.isInvited));
  const canChat = me.isHost || me.status === 'going';
  const active = me.status === 'going' || me.status === 'waitlisted' || me.status === 'requested';
  const location = a.location as { kind?: string; name?: string } | null;
  const where = location?.name || (location?.kind ? t(`activities:create.locationKind.${location.kind}`, { defaultValue: '' }) : '');
  const canLeave = !closed && !me.isMainHost && (me.status === 'going' || me.status === 'waitlisted');
  const awaitingApproval = !closed && me.status === 'requested';
  const canRespondToInvite = !closed && a.status !== 'draft' && !me.isHost && me.isInvited
    && me.invitationAccepted === null && me.status !== 'going' && me.status !== 'waitlisted';
  const declinedPrivateInvite = me.invitationAccepted === false && (a.visibility === 'invite' || a.join_policy === 'invite');
  const canJoin = !closed && !me.isMainHost && !active && !canRespondToInvite && !declinedPrivateInvite;
  const canDelete = a.host_id === me.userId;
  const mutationError = respondToInvite.error ?? join.error ?? decide.error;
  const actionError = remove.error ?? leave.error;

  return (
    <Screen
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
      header={
        <SubHeader
          title={title}
          alignTop
          titleAccessory={<SubjectThumbnail kind="activity" />}
          actions={<ActivityScheduleIndicator startsAt={a.starts_at} status={a.status} now={query.now} />}
          showProfile={false}
        />
      }
      footer={canChat || canDelete || canLeave ? (
        <BottomActionBar
          center={canChat ? (
            <Link href={{ pathname: '/(app)/chat/[kind]/[id]', params: { kind: 'activity', id: a.id } }} asChild>
              <Button size="icon" className="rounded-full" aria-label={t('activities:chat')}>
                <MessageCircle size={18} color={palette[scheme].primaryForeground} />
              </Button>
            </Link>
          ) : null}
          leading={canDelete ? (
            <ConfirmButton
              triggerIconLabel={t('common:actions.delete')}
              onConfirm={() => remove.mutate(undefined, { onSuccess: () => router.replace('/') })}
              loading={remove.isPending}
            >
              <Trash2 size={18} color={palette[scheme].destructive} />
            </ConfirmButton>
          ) : canLeave ? (
            <ConfirmButton
              triggerIconLabel={t('common:actions.leave')}
              message={t('activities:confirmLeave')}
              onConfirm={() => leave.mutate(undefined)}
              loading={leave.isPending}
            >
              <LogOut size={18} color={palette[scheme].destructive} style={{ transform: [{ rotate: '180deg' }] }} />
            </ConfirmButton>
          ) : null}
          feedback={actionError ? (
            <Text role="alert" className="text-destructive">{t(errorMessageKey(actionError))}</Text>
          ) : null}
        >
          {me.isHost ? (
            <Button
              variant="outline"
              className="border-foreground/35"
              size="icon"
              aria-label={t('common:actions.copyActivity')}
              onPress={() => router.push({ pathname: '/(app)/activities/[id]/copy', params: { id: a.id } })}
            >
              <Copy size={18} color={palette[scheme].foreground} />
            </Button>
          ) : null}
          {!closed && me.isHost ? (
            <Link href={{ pathname: '/(app)/activities/[id]/edit', params: { id: a.id } }} asChild>
              <Button variant="outline" size="icon" className="border-foreground/35" aria-label={t('common:actions.edit')}>
                <Pencil size={18} color={palette[scheme].foreground} />
              </Button>
            </Link>
          ) : null}
        </BottomActionBar>
      ) : undefined}
    >
      <Card className="gap-4">
        <CoverImage cover={a.cover_path} className="aspect-[2.4] rounded-2xl" />
        <CardRows>
          {a.description ? (
            <ActivityField label={t('activities:fields.description')}><Text wrapLongWords>{a.description}</Text></ActivityField>
          ) : null}
          {data.typeKey !== 'freeform' ? (
            <ActivityField label={t('activities:fields.type')}>
              <Badge variant="outline" className="max-w-full px-3 py-1">
                <Text wrapLongWords className="min-w-0 shrink text-sm">{data.typeName ?? t(`activityTypes:${data.typeKey}.name`, { defaultValue: data.typeKey })}</Text>
              </Badge>
            </ActivityField>
          ) : null}
          <ActivityField label={t(a.status === 'confirmed' ? 'activities:detail.isTakingPlace' : 'activities:detail.statusLabel')}>
            <Badge variant={a.status === 'confirmed' ? 'default' : 'secondary'} className="px-3 py-1">
              <Text className="text-sm">{t(a.status === 'confirmed' && data.typeKey === 'lunch_out' ? 'activities:status.lunchConfirmed' : `activities:status.${a.status}`)}</Text>
            </Badge>
          </ActivityField>
          <ActivityField label={t('activities:fields.startsAt')}>
            <Text>{a.starts_at ? formatDateTime(a.starts_at) : t('activities:detail.noTime')}</Text>
          </ActivityField>
          {a.ends_at ? (
            <ActivityField label={t('activities:fields.endsAt')}><Text>{formatDateTime(a.ends_at)}</Text></ActivityField>
          ) : null}
          {where ? (
            <ActivityField label={t('activities:fields.location')}><Text wrapLongWords>{where}</Text></ActivityField>
          ) : null}
          <ActivityField label={t('activities:fields.visibility')}>
            <Text>{t(`activities:visibility.${a.visibility}`)}</Text>
          </ActivityField>
          {mainHost ? (
            <ActivityField label={t('activities:feed.host')}>
              <Text wrapLongWords>{me.isMainHost ? t('activities:detail.youAreHost') : mainHost.displayName}</Text>
            </ActivityField>
          ) : null}
        </CardRows>
      </Card>

      {canRespondToInvite || canJoin || awaitingApproval || me.invitationAccepted === false || (canLeave && me.status !== 'going') || (!closed && mutationError) ? (
        <View className="gap-2">
          {canRespondToInvite ? (
            <View className="flex-row flex-wrap gap-2">
              <Button
                onPress={() => respondToInvite.mutate(true)}
                disabled={respondToInvite.isPending}
                loading={respondToInvite.isPending && respondToInvite.variables === true}
              >
                <Text>{t('activities:acceptInvite')}</Text>
              </Button>
              <Button
                variant="outline"
                onPress={() => respondToInvite.mutate(false)}
                disabled={respondToInvite.isPending}
                loading={respondToInvite.isPending && respondToInvite.variables === false}
              >
                <Text>{t('activities:declineInvite')}</Text>
              </Button>
            </View>
          ) : null}
          {me.invitationAccepted === false ? <Text variant="muted">{t('activities:inviteDeclined')}</Text> : null}
          {canJoin ? (
            <Button onPress={() => join.mutate(undefined)} loading={join.isPending}>
              <Text>{t(a.join_policy === 'approval' ? 'activities:requestToJoin' : 'common:actions.join')}</Text>
            </Button>
          ) : null}
          {canLeave && me.status === 'waitlisted' ? <Text>{t('activities:waitlisted')}</Text> : null}
          {awaitingApproval ? <Text>{t('activities:requestSent')}</Text> : null}
          {mutationError ? (
            <Text role="alert" className="text-destructive">
              {t(errorMessageKey(mutationError))}
            </Text>
          ) : null}
        </View>
      ) : null}

      <DetailsCard data={data} />

      <Card>
        <CardHeader divided className="flex-row items-center justify-between gap-3">
          <CardTitle className="min-w-0 shrink text-xl">{t('activities:detail.participantsTitle')}</CardTitle>
          <Text variant="label" className="ml-auto shrink-0">
            {t('activities:detail.going')} ({going.length}{a.max_participants ? `/${a.max_participants}` : ''})
          </Text>
        </CardHeader>
        <PeopleList people={going} hosts={data.hosts} />
        {waitlisted.length ? <PeopleList title={`${t('activities:detail.waitlist')} (${waitlisted.length})`} people={waitlisted} /> : null}
        {me.isHost && requested.length ? (
          <View className="gap-2">
            <Text variant="label">
              {t('activities:detail.requests')} ({requested.length})
            </Text>
            <CardRows>
              {requested.map((p) => (
                <View key={p.userId} className="flex-row flex-wrap items-center gap-2">
                  <UserAvatar userId={p.userId} path={p.avatarPath} name={p.displayName} size={32} presenceSize={8} />
                  <Text wrapLongWords className="min-w-0 grow basis-32">{p.displayName}</Text>
                  <Button
                    size="icon"
                    aria-label={t('activities:detail.accept')}
                    disabled={decide.isPending}
                    loading={decide.isPending && decide.variables?.userId === p.userId && decide.variables.accept}
                    onPress={() => decide.mutate({ userId: p.userId, accept: true })}
                  >
                    <Check size={18} color={palette[scheme].primaryForeground} />
                  </Button>
                  <Button
                    size="icon"
                    variant="outline"
                    aria-label={t('activities:detail.decline')}
                    disabled={decide.isPending}
                    loading={decide.isPending && decide.variables?.userId === p.userId && !decide.variables.accept}
                    onPress={() => decide.mutate({ userId: p.userId, accept: false })}
                  >
                    <X size={18} color={palette[scheme].foreground} />
                  </Button>
                </View>
              ))}
            </CardRows>
          </View>
        ) : null}
      </Card>

      {canInvite || a.visibility === 'invite' || (me.isHost && data.invited.length > 0) ? (
        <Invitations data={data} canInvite={canInvite} />
      ) : null}

      {definition?.modules.includes('orders') || data.typeModules.includes('orders') ? <Orders data={data} /> : null}

      {me.isMainHost && !closed ? <CoHosts data={data} /> : null}

      {!me.isHost && org.data ? (
        <ReportForm
          label={t('activities:report')}
          loading={report.isPending}
          error={report.error}
          done={report.isSuccess}
          onSubmit={(reason) => report.mutate({ orgId: org.data!.id, subjectType: 'activity', subjectId: a.id, reason })}
        />
      ) : null}
    </Screen>
  );
}

function ActivityField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View className="gap-1">
      <Text variant="muted">{label}</Text>
      {children}
    </View>
  );
}

function PeopleList({
  title,
  people,
  hosts,
}: {
  title?: string;
  people: { userId: string; displayName: string; avatarPath: string | null }[];
  hosts?: ActivityDetail['hosts'];
}) {
  const { t } = useTranslation('activities');
  const hostRoles = new Map(hosts?.map(({ userId, role }) => [userId, role]));

  return (
    <View className="gap-1">
      {title ? <Text variant="label">{title}</Text> : null}
      <CardRows>
        {people.length ? people.map((p) => {
          const role = hostRoles.get(p.userId);
          const roleKey = role === 'host' ? 'edit.mainOrganizer' : role === 'co_host' ? 'edit.coHost' : 'detail.participant';
          return (
            <PersonRow
              key={p.userId}
              {...p}
              nameAccessory={hosts ? (
                <Badge variant="secondary" className="self-center"><Text>{t(roleKey)}</Text></Badge>
              ) : null}
            />
          );
        }) : <Text variant="muted">-</Text>}
      </CardRows>
    </View>
  );
}

function formatValue(value: Json, optionsPrefix: string | undefined, tr: (key: string, defaultValue?: string) => string): string {
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'boolean') return tr(value ? 'common:yes' : 'common:no');
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return formatDateTime(value);
  if (optionsPrefix) return tr(`${nsKey(optionsPrefix)}.${String(value)}`, String(value));
  return String(value);
}

function DetailsCard({ data }: { data: ActivityDetail }) {
  const { t } = useTranslation(['activities', 'activityTypes', 'common']);
  const definition = savedActivityTypeDefinitions.find((d) => d.key === data.typeKey);
  if (!definition) return null;
  const details = (data.activity.details ?? {}) as Record<string, Json>;
  const rows = definition.uiSchema.fields
    .map((f) => {
      const value = f.private ? data.privateDetails?.[f.name] : details[f.name];
      return value === undefined || value === null || value === '' ? null : { field: f, value };
    })
    .filter((r) => r !== null);
  if (!rows.length) return null;
  return (
    <Card>
      <CardTitle divided className="text-xl">{t('activities:detail.details')}</CardTitle>
      <CardRows>
        {rows.map(({ field, value }) => (
          <View key={field.name} className="gap-0.5">
            <Text variant="muted">
              {t(nsKey(field.labelKey))}
              {field.private ? ` · ${t('activities:detail.privateDetails')}` : ''}
            </Text>
            <Text>{formatValue(value, field.optionsKeyPrefix, (k, d) => String(t(k, { defaultValue: d ?? k })))}</Text>
          </View>
        ))}
      </CardRows>
    </Card>
  );
}

function Invitations({ data, canInvite }: { data: ActivityDetail; canInvite: boolean }) {
  const { t } = useTranslation(['activities', 'errors']);
  const { scheme } = useTheme();
  const invite = useInvite(data.activity.id);
  const revoke = useRevokeActivityInvite(data.activity.id);

  return (
    <Card>
      <CardTitle divided className="text-xl">{t('activities:detail.invitations')}</CardTitle>
      {canInvite ? (
        <MemberSelectionMenu
          orgId={data.activity.organization_id}
          label={t('activities:detail.inviteMore')}
          exclude={[data.me.userId, ...data.invited.map((i) => i.userId), ...data.hosts.map((h) => h.userId)]}
          pending={invite.isPending}
          error={invite.error}
          onSubmit={(selected, onSuccess) => invite.mutate(selected, { onSuccess })}
        />
      ) : null}
      {data.invited.length ? (
        <View className="gap-1">
          <Text variant="label">{t('activities:detail.invited')} ({data.invited.length})</Text>
          <CardRows>
            {data.invited.map((person) => (
              <View key={person.userId} className="flex-row items-center gap-2">
                <UserAvatar userId={person.userId} path={person.avatarPath} name={person.displayName} size={32} presenceSize={8} />
                <Text wrapLongWords className="min-w-0 flex-1">{person.displayName}</Text>
                {canInvite && (data.me.isHost || person.invitedBy === data.me.userId) ? (
                  <ConfirmButton
                    triggerIconLabel={t('activities:detail.revokeInvite', { name: person.displayName })}
                    triggerClassName={compactDeleteButtonClass}
                    message={t('activities:detail.confirmRevokeInvite', { name: person.displayName })}
                    disabled={revoke.isPending}
                    loading={revoke.isPending && revoke.variables === person.userId}
                    onConfirm={() => revoke.mutate(person.userId)}
                  >
                    <Trash2 size={14} color={palette[scheme].destructive} />
                  </ConfirmButton>
                ) : null}
              </View>
            ))}
          </CardRows>
        </View>
      ) : null}
      {revoke.error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(revoke.error))}</Text> : null}
    </Card>
  );
}

function Orders({ data }: { data: ActivityDetail }) {
  const { t } = useTranslation(['activities', 'common', 'errors']);
  const { scheme } = useTheme();
  const add = useAddOrder(data.activity.id);
  const remove = useDeleteOrder(data.activity.id);
  const [item, setItem] = useState('');
  const [note, setNote] = useState('');
  const [price, setPrice] = useState('');
  const canOrder = data.me.status === 'going' && data.activity.status !== 'cancelled' && data.activity.status !== 'completed';

  const total = data.orders.reduce((sum, o) => sum + (o.price_cents ?? 0), 0);

  return (
    <Card>
      <CardTitle divided className="text-xl">
        {t('activities:detail.orders')} ({data.orders.length})
      </CardTitle>
      {data.orders.length === 0 ? <Text variant="muted">{t('activities:detail.noOrders')}</Text> : null}
      <CardRows>
        {data.orders.map((o) => (
          <View key={o.id} className="flex-row flex-wrap items-center gap-2">
            <View className="min-w-0 grow basis-40">
              <Text variant="small" wrapLongWords>
                {o.displayName}: {o.item}
              </Text>
              {o.note ? <Text variant="muted" wrapLongWords>{o.note}</Text> : null}
            </View>
            {o.price_cents !== null ? <Text variant="small">{(o.price_cents / 100).toFixed(0)} {o.currency}</Text> : null}
            {o.user_id === data.me.userId || data.me.isHost ? (
              <Button variant="destructiveOutline" size="icon" className={compactDeleteButtonClass} aria-label={t('common:actions.delete')} onPress={() => remove.mutate(o.id)}>
                <Trash2 size={14} color={palette[scheme].destructive} />
              </Button>
            ) : null}
          </View>
        ))}
      </CardRows>
      {total > 0 ? <Text variant="small">Σ {(total / 100).toFixed(0)} {data.orders[0]?.currency ?? 'RSD'}</Text> : null}

      {canOrder ? (
        <View className="gap-6">
          <Input value={item} onChangeText={setItem} placeholder={t('activities:detail.orderItem')} aria-label={t('activities:detail.orderItem')} maxLength={200} />
          <View className="flex-row flex-wrap gap-6">
            <Input className="min-w-0 grow basis-44" value={note} onChangeText={setNote} placeholder={t('activities:detail.orderNote')} aria-label={t('activities:detail.orderNote')} maxLength={300} />
            <Input className="min-w-0 grow basis-40" value={price} onChangeText={setPrice} keyboardType="number-pad" placeholder={t('activities:detail.orderPrice')} aria-label={t('activities:detail.orderPrice')} />
          </View>
          {add.error ? (
            <Text role="alert" className="text-destructive">
              {t(errorMessageKey(add.error))}
            </Text>
          ) : null}
          <Button
            disabled={item.trim() === ''}
            loading={add.isPending}
            onPress={() => {
              const p = Number(price);
              add.mutate(
                { item, note, priceCents: price.trim() && Number.isFinite(p) && p >= 0 ? Math.round(p * 100) : undefined },
                {
                  onSuccess: () => {
                    setItem('');
                    setNote('');
                    setPrice('');
                  },
                },
              );
            }}
          >
            <Text>{t('activities:detail.addOrder')}</Text>
          </Button>
        </View>
      ) : (
        <Text variant="muted">{t('activities:detail.ordersJoinFirst')}</Text>
      )}
    </Card>
  );
}

function CoHosts({ data }: { data: ActivityDetail }) {
  const { t } = useTranslation(['activities', 'errors']);
  const { scheme } = useTheme();
  const add = useAddCoHost(data.activity.id);
  const removeCoHost = useRemoveCoHost(data.activity.id);
  const [adding, setAdding] = useState(false);

  const addOrganizers = async (selected: string[], onSuccess: () => void) => {
    setAdding(true);
    try {
      for (const userId of selected) await add.mutateAsync(userId);
      onSuccess();
    } catch {
      // The failed mutation exposes its error in the menu.
    } finally {
      setAdding(false);
    }
  };

  return (
    <Card>
      <CardTitle divided className="text-xl">{t('activities:edit.coHosts')}</CardTitle>
      <MemberSelectionMenu
        orgId={data.activity.organization_id}
        label={t('activities:edit.addCoHost')}
        submitLabel={t('activities:edit.addCoHost')}
        exclude={data.hosts.map((host) => host.userId)}
        pending={adding}
        error={add.error}
        onSubmit={(selected, onSuccess) => void addOrganizers(selected, onSuccess)}
      />
      <CardRows>
        {data.hosts.map((host) => (
          <View key={host.userId} className="flex-row flex-wrap items-center gap-2">
            <UserAvatar userId={host.userId} path={host.avatarPath} name={host.displayName} size={32} presenceSize={8} />
            <Text wrapLongWords className="min-w-0 grow basis-32">{host.displayName}</Text>
            <Badge variant="secondary" className="self-center">
              <Text>{t(host.role === 'host' ? 'activities:edit.mainOrganizer' : 'activities:edit.coHost')}</Text>
            </Badge>
            {host.role === 'co_host' ? (
              <Button
                size="icon"
                variant="destructiveOutline"
                className={compactDeleteButtonClass}
                aria-label={t('activities:edit.removeCoHost', { name: host.displayName })}
                disabled={adding || removeCoHost.isPending}
                onPress={() => removeCoHost.mutate(host.userId)}
              >
                <Trash2 size={14} color={palette[scheme].destructive} />
              </Button>
            ) : null}
          </View>
        ))}
      </CardRows>
      {removeCoHost.error ? (
        <Text role="alert" className="text-destructive">
          {t(errorMessageKey(removeCoHost.error))}
        </Text>
      ) : null}
    </Card>
  );
}
