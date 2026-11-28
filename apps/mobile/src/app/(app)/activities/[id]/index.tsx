import { useState } from 'react';
import { View } from 'react-native';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Copy, Lock, LogOut, MessageCircle, Pencil, Trash2 } from 'lucide-react-native';

import { savedActivityTypeDefinitions, type Json } from '@organizer/schemas';
import { Badge, Button, Card, Input, palette, Text } from '@organizer/ui';
import { ActivityScheduleIndicator } from '@/components/activity-schedule-indicator';
import { BottomActionBar } from '@/components/bottom-action-bar';
import { ConfirmButton } from '@/components/confirm-button';
import { CoverImage } from '@/components/cover-image';
import { nsKey } from '@/components/details-fields';
import { LoadingScreen } from '@/components/loading-screen';
import { SubHeader } from '@/components/main-screen';
import { MemberSelectionMenu } from '@/components/member-selection-menu';
import { ReportForm, ReportablePerson } from '@/components/report-form';
import { Screen } from '@/components/screen';
import {
  useActivity,
  useAddCoHost,
  useAddOrder,
  useDecideParticipation,
  useDeleteOrder,
  useInvite,
  useJoinActivity,
  useLeaveActivity,
  useRemoveActivity,
  useRemoveCoHost,
  useRevokeActivityInvite,
  type ActivityDetail,
} from '@/lib/activities';
import { useReport } from '@/lib/admin';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { useMyOrg } from '@/lib/org';
import { useTheme } from '@/providers/theme-provider';

const removePersonButtonClass = 'h-9 min-h-9 w-9 rounded-full';

export default function ActivityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation(['activities', 'activityTypes', 'common', 'errors']);
  const { scheme } = useTheme();
  const query = useActivity(id);
  const join = useJoinActivity(id);
  const leave = useLeaveActivity(id);
  const decide = useDecideParticipation(id);
  const remove = useRemoveActivity(id);
  const report = useReport();
  const userReport = useReport();
  const org = useMyOrg();
  const [reportingUserId, setReportingUserId] = useState<string | null>(null);

  if (query.isLoading) return <LoadingScreen />;
  const header = <SubHeader title={t('activities:detail.title')} showProfile={false} />;
  const data = query.data;
  if (!data) {
    return (
      <Screen header={header}>
        <Text>{query.error ? t(errorMessageKey(query.error)) : t('activities:detail.notFound')}</Text>
      </Screen>
    );
  }

  const { activity: a, me } = data;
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
  const canLeave = !closed && !me.isMainHost && active;
  const canJoin = !closed && !me.isMainHost && !active;
  const canDelete = a.host_id === me.userId;
  const mutationError = join.error ?? decide.error;
  const actionError = remove.error ?? leave.error;
  const reportPerson = org.data
    ? {
        currentUserId: me.userId,
        selectedUserId: reportingUserId,
        onSelect: (userId: string) => {
          userReport.reset();
          setReportingUserId(userId);
        },
        onCancel: () => setReportingUserId(null),
        onSubmit: (userId: string, reason: string) => userReport.mutate({ orgId: a.organization_id, subjectType: 'user', subjectId: userId, reason }),
        loading: userReport.isPending,
        error: userReport.error,
        done: userReport.isSuccess,
      }
    : undefined;

  return (
    <Screen
      header={header}
      footer={canChat || canDelete || canLeave ? (
        <BottomActionBar
          leading={canDelete ? (
            <ConfirmButton
              triggerIconLabel={t('common:actions.delete')}
              onConfirm={() => remove.mutate(undefined, { onSuccess: () => router.replace('/') })}
              loading={remove.isPending}
            >
              <Trash2 size={18} color={palette[scheme].destructive} />
            </ConfirmButton>
          ) : canLeave ? (
            <Button variant="destructiveOutline" size="icon" aria-label={t('common:actions.leave')} onPress={() => leave.mutate(undefined)} loading={leave.isPending}>
              <LogOut size={18} color={palette[scheme].destructive} />
            </Button>
          ) : null}
          feedback={actionError ? (
            <Text role="alert" className="text-destructive">{t(errorMessageKey(actionError))}</Text>
          ) : null}
        >
          {!closed && me.isHost ? (
            <Link href={{ pathname: '/(app)/activities/[id]/edit', params: { id: a.id } }} asChild>
              <Button variant="outline" size="icon" aria-label={t('common:actions.edit')}>
                <Pencil size={18} color={palette[scheme].foreground} />
              </Button>
            </Link>
          ) : null}
          {me.isHost ? (
            <Button
              variant="outline"
              size="icon"
              aria-label={t('common:actions.copyActivity')}
              onPress={() => router.push({ pathname: '/(app)/activities/[id]/copy', params: { id: a.id } })}
            >
              <Copy size={18} color={palette[scheme].foreground} />
            </Button>
          ) : null}
          {canChat ? (
            <Link href={{ pathname: '/(app)/chat/[kind]/[id]', params: { kind: 'activity', id: a.id } }} asChild>
              <Button size="icon" className="rounded-full" aria-label={t('activities:chat')}>
                <MessageCircle size={22} color={palette[scheme].primaryForeground} />
              </Button>
            </Link>
          ) : null}
        </BottomActionBar>
      ) : undefined}
    >
      <View className="gap-2">
        <View className="flex-row flex-wrap items-center gap-2">
          {data.typeKey !== 'freeform' ? (
            <Badge variant="outline">
              <Text wrapLongWords>{data.typeName ?? t(`activityTypes:${data.typeKey}.name`, { defaultValue: data.typeKey })}</Text>
            </Badge>
          ) : null}
          <Badge variant={a.status === 'confirmed' ? 'default' : 'secondary'}>
            <Text>{t(a.status === 'confirmed' && data.typeKey === 'lunch_out' ? 'activities:status.lunchConfirmed' : `activities:status.${a.status}`)}</Text>
          </Badge>
          {a.visibility === 'invite' ? (
            <View className="flex-row items-center gap-1">
              <Lock size={14} color={palette[scheme].mutedForeground} />
              <Text variant="muted">{t('activities:detail.private')}</Text>
            </View>
          ) : null}
        </View>
        <View className="flex-row items-center gap-2">
          <ActivityScheduleIndicator startsAt={a.starts_at} status={a.status} now={query.now} />
          <Text variant="h1" className="min-w-0 flex-1">{a.title}</Text>
        </View>
        <CoverImage cover={a.cover_path} />
        <Text variant="muted">
          {[
            a.starts_at ? formatDateTime(a.starts_at) : t('activities:detail.noTime'),
            location?.name || (location?.kind ? t(`activities:create.locationKind.${location.kind}`, { defaultValue: '' }) : ''),
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {a.ends_at ? (
          <Text variant="muted">{t('activities:detail.endsAt', { date: formatDateTime(a.ends_at) })}</Text>
        ) : null}
        {mainHost ? <Text variant="small" wrapLongWords>{me.isMainHost ? t('activities:detail.youAreHost') : t('activities:detail.hostedBy', { name: mainHost.displayName })}</Text> : null}
        {a.description ? <Text>{a.description}</Text> : null}
      </View>

      {canJoin || (canLeave && me.status !== 'going') || (!closed && mutationError) ? (
        <View className="gap-2">
          {canJoin ? (
            <Button onPress={() => join.mutate(undefined)} loading={join.isPending}>
              <Text>{t('common:actions.join')}</Text>
            </Button>
          ) : null}
          {canLeave && me.status === 'waitlisted' ? <Text>{t('activities:waitlisted')}</Text> : null}
          {canLeave && me.status === 'requested' ? <Text>{t('activities:requestSent')}</Text> : null}
          {mutationError ? (
            <Text role="alert" className="text-destructive">
              {t(errorMessageKey(mutationError))}
            </Text>
          ) : null}
        </View>
      ) : null}

      <DetailsCard data={data} />

      <Card>
        <Text variant="h3" className="mb-2">{t('activities:detail.participantsTitle')}</Text>
        <PeopleList title={`${t('activities:detail.going')} (${going.length}${a.max_participants ? `/${a.max_participants}` : ''})`} people={going} reportPerson={reportPerson} />
        {waitlisted.length ? <PeopleList title={`${t('activities:detail.waitlist')} (${waitlisted.length})`} people={waitlisted} reportPerson={reportPerson} /> : null}
        {me.isHost && requested.length ? (
          <View className="gap-2">
            <Text variant="label">
              {t('activities:detail.requests')} ({requested.length})
            </Text>
            {requested.map((p) => (
              <View key={p.userId} className="flex-row flex-wrap items-center gap-2">
                <Text wrapLongWords className="min-w-0 grow basis-32">{p.displayName}</Text>
                <Button size="sm" onPress={() => decide.mutate({ userId: p.userId, accept: true })}>
                  <Text>{t('activities:detail.accept')}</Text>
                </Button>
                <Button size="sm" variant="outline" onPress={() => decide.mutate({ userId: p.userId, accept: false })}>
                  <Text>{t('activities:detail.decline')}</Text>
                </Button>
              </View>
            ))}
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

function PeopleList({
  title,
  people,
  reportPerson,
}: {
  title: string;
  people: { userId: string; displayName: string }[];
  reportPerson?: Omit<Parameters<typeof ReportablePerson>[0], 'userId' | 'displayName'>;
}) {
  return (
    <View className="gap-1">
      <Text variant="label">{title}</Text>
      {people.length
        ? people.map((p) => <ReportablePerson key={p.userId} userId={p.userId} displayName={p.displayName} {...reportPerson} />)
        : <Text variant="muted">-</Text>}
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
      <Text variant="h3" className="mb-2">{t('activities:detail.details')}</Text>
      {rows.map(({ field, value }) => (
        <View key={field.name} className="gap-0.5">
          <Text variant="muted">
            {t(nsKey(field.labelKey))}
            {field.private ? ` · ${t('activities:detail.privateDetails')}` : ''}
          </Text>
          <Text>{formatValue(value, field.optionsKeyPrefix, (k, d) => String(t(k, { defaultValue: d ?? k })))}</Text>
        </View>
      ))}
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
      <Text variant="h3" className="mb-2">{t('activities:detail.invitations')}</Text>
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
          {data.invited.map((person) => (
            <View key={person.userId} className="flex-row items-center gap-2">
              <Text wrapLongWords className="min-w-0 flex-1">{person.displayName}</Text>
              {canInvite && (data.me.isHost || person.invitedBy === data.me.userId) ? (
                <ConfirmButton
                  triggerIconLabel={t('activities:detail.revokeInvite', { name: person.displayName })}
                  triggerClassName="h-8 w-8 !min-h-8 rounded-full"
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
      <Text variant="h3" className="mb-2">
        {t('activities:detail.orders')} ({data.orders.length})
      </Text>
      {data.orders.length === 0 ? <Text variant="muted">{t('activities:detail.noOrders')}</Text> : null}
      {data.orders.map((o) => (
        <View key={o.id} className="flex-row flex-wrap items-center gap-2 border-b border-border pb-2">
          <View className="min-w-0 grow basis-40">
            <Text variant="small" wrapLongWords>
              {o.displayName}: {o.item}
            </Text>
            {o.note ? <Text variant="muted" wrapLongWords>{o.note}</Text> : null}
          </View>
          {o.price_cents !== null ? <Text variant="small">{(o.price_cents / 100).toFixed(0)} {o.currency}</Text> : null}
          {o.user_id === data.me.userId || data.me.isHost ? (
            <Button variant="destructiveOutline" size="icon" aria-label={t('common:actions.delete')} onPress={() => remove.mutate(o.id)}>
              <Trash2 size={18} color={palette[scheme].destructive} />
            </Button>
          ) : null}
        </View>
      ))}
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
      <Text variant="h3" className="mb-2">{t('activities:edit.coHosts')}</Text>
      <MemberSelectionMenu
        orgId={data.activity.organization_id}
        label={t('activities:edit.addCoHost')}
        submitLabel={t('activities:edit.addCoHost')}
        exclude={data.hosts.map((host) => host.userId)}
        pending={adding}
        error={add.error}
        onSubmit={(selected, onSuccess) => void addOrganizers(selected, onSuccess)}
      />
      {data.hosts.map((host) => (
        <View key={host.userId} className="flex-row flex-wrap items-center gap-2">
          <View className="min-w-0 grow basis-32">
            <Text wrapLongWords>{host.displayName}</Text>
            {host.role === 'host' ? <Text variant="muted">{t('activities:edit.mainOrganizer')}</Text> : null}
          </View>
          {host.role === 'co_host' ? (
            <Button
              size="icon"
              variant="destructiveOutline"
              className={removePersonButtonClass}
              aria-label={t('activities:edit.removeCoHost', { name: host.displayName })}
              disabled={adding || removeCoHost.isPending}
              onPress={() => removeCoHost.mutate(host.userId)}
            >
              <Trash2 size={15} color={palette[scheme].destructive} />
            </Button>
          ) : null}
        </View>
      ))}
      {removeCoHost.error ? (
        <Text role="alert" className="text-destructive">
          {t(errorMessageKey(removeCoHost.error))}
        </Text>
      ) : null}
    </Card>
  );
}
