import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, View } from 'react-native';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ellipsis, LogOut, MessageCircle, Pencil, Plus, Trash2 } from 'lucide-react-native';

import { Badge, Button, Card, Input, palette, Text } from '@organizer/ui';
import { AnchoredMenu } from '@/components/anchored-menu';
import { ActivityCard } from '@/components/activity-card';
import { BottomActionBar } from '@/components/bottom-action-bar';
import { ConfirmButton, ConfirmDialog } from '@/components/confirm-button';
import { LoadingScreen } from '@/components/loading-screen';
import { SubHeader } from '@/components/main-screen';
import { MemberSelectionMenu } from '@/components/member-selection-menu';
import { ReportForm, ReportablePerson } from '@/components/report-form';
import { Screen } from '@/components/screen';
import { CoverImage } from '@/components/cover-image';
import { TribeForm } from '@/components/tribe-form';
import { useFeed } from '@/lib/activities';
import { useReport } from '@/lib/admin';
import { errorMessageKey } from '@/lib/errors';
import { useMyOrg } from '@/lib/org';
import {
  useAddTribeMembers,
  useArchiveTribe,
  useDecideTribeRequest,
  useJoinTribe,
  useLeaveTribe,
  useRemoveTribeMember,
  useSetTribeRole,
  useTransferLeadership,
  useTribe,
  useUpdateTribe,
  type TribeDetail,
  type TribeMember,
} from '@/lib/tribes';
import { useTheme } from '@/providers/theme-provider';

export default function TribeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation(['tribes', 'activities', 'common', 'errors']);
  const { scheme } = useTheme();
  const org = useMyOrg();
  const query = useTribe(id);
  const feed = useFeed(org.data?.id);
  const join = useJoinTribe(id);
  const leave = useLeaveTribe(id);
  const archive = useArchiveTribe(id);
  const update = useUpdateTribe(id);
  const report = useReport();
  const userReport = useReport();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState('');
  const [reportingUserId, setReportingUserId] = useState<string | null>(null);

  if (query.isLoading) return <LoadingScreen />;
  const data = query.data;
  if (!data || data.tribe.status !== 'active') {
    return (
      <Screen header={<SubHeader title={t('tribes:detailTitle')} fallback="/tribes" showProfile={false} />}>
        <Text>{query.error ? t(errorMessageKey(query.error)) : t('tribes:notFound')}</Text>
      </Screen>
    );
  }

  const { tribe, me } = data;
  const orgId = tribe.organization_id;
  const isLeader = me.role === 'leader';
  const isMod = me.role === 'moderator';
  const isMember = !!me.role;
  const active = data.members.filter((m) => m.status === 'active');
  const requests = data.members.filter((m) => m.status === 'requested');
  const activities = (feed.data ?? []).filter((a) => a.tribeId === tribe.id);
  const canPost = isMember && !!orgId && org.data?.role !== 'guest';
  const canChat = isMember && !!data.conversationId;
  const canLeave = isMember && !isLeader;
  const canDelete = tribe.created_by === me.userId;
  const error = join.error ?? (!canLeave ? leave.error : null);
  const actionError = archive.error ?? (canLeave ? leave.error : null);

  return (
    <Screen
      header={
        <SubHeader
          title={t('tribes:detailTitle')}
          fallback="/tribes"
          showProfile={false}
          actions={canPost ? (
            <Link href={{ pathname: '/(app)/activities/new', params: { tribeId: tribe.id } }} asChild>
              <Button size="icon" className="rounded-full" aria-label={t('common:actions.addActivity')}>
                <Plus size={22} color={palette[scheme].primaryForeground} />
              </Button>
            </Link>
          ) : undefined}
        />
      }
      scrollRef={scrollRef}
      footer={isLeader || canChat || canDelete || canLeave ? (
        <BottomActionBar
          leading={
            <>
              {canDelete ? (
                <ConfirmButton
                  triggerIconLabel={t('tribes:delete')}
                  loading={archive.isPending}
                  onConfirm={() => archive.mutate(undefined, { onSuccess: () => router.replace('/tribes') })}
                >
                  <Trash2 size={18} color={palette[scheme].destructive} />
                </ConfirmButton>
              ) : null}
              {canLeave ? (
                <ConfirmButton triggerIconLabel={t('common:actions.leave')} onConfirm={() => leave.mutate(undefined)} loading={leave.isPending}>
                  <LogOut size={18} color={palette[scheme].destructive} />
                </ConfirmButton>
              ) : null}
            </>
          }
          feedback={actionError ? (
            <Text role="alert" className="text-destructive">{t(errorMessageKey(actionError))}</Text>
          ) : null}
        >
          {isLeader ? (
            <Button
              variant="outline"
              size="icon"
              aria-label={t('common:actions.edit')}
              aria-expanded={editing}
              onPress={() => {
                setEditing((open) => !open);
                scrollRef.current?.scrollTo({ y: 0, animated: false });
              }}
            >
              <Pencil size={18} color={palette[scheme].foreground} />
            </Button>
          ) : null}
          {canChat ? (
            <Link href={{ pathname: '/(app)/chat/[kind]/[id]', params: { kind: 'tribe', id: tribe.id } }} asChild>
              <Button size="icon" className="rounded-full" aria-label={t('activities:chat')}>
                <MessageCircle size={22} color={palette[scheme].primaryForeground} />
              </Button>
            </Link>
          ) : null}
        </BottomActionBar>
      ) : undefined}
    >
      {editing ? (
        <TribeForm
          initial={{ cover: tribe.cover_path, name: tribe.name, description: tribe.description ?? '', joinPolicy: tribe.join_policy, isListed: tribe.is_listed }}
          submitLabel={t('common:actions.save')}
          loading={update.isPending}
          error={update.error}
          onSubmit={(input) => update.mutate(input, { onSuccess: () => setEditing(false) })}
        />
      ) : (
        <View className="gap-2">
          <View className="flex-row flex-wrap items-center gap-2">
            <Badge variant="outline">
              <Text>{t(`tribes:joinPolicy.${tribe.join_policy}`)}</Text>
            </Badge>
            {!tribe.is_listed ? (
              <Badge variant="outline">
                <Text>{t('tribes:unlisted')}</Text>
              </Badge>
            ) : null}
            {me.role ? (
              <Badge variant="secondary">
                <Text>{t(`tribes:roles.${me.role}`)}</Text>
              </Badge>
            ) : null}
          </View>
          <Text variant="h1">{tribe.name}</Text>
          <CoverImage cover={tribe.cover_path} />
          {tribe.description ? <Text>{tribe.description}</Text> : null}
          <Text variant="small">{t('tribes:members', { count: active.length })}</Text>
        </View>
      )}

      <View className="gap-2">
        {!isMember && me.status !== 'requested' && me.status !== 'banned' && tribe.join_policy !== 'invite' ? (
          <View className="gap-2">
            {tribe.join_policy === 'approval' ? (
              <Input value={message} onChangeText={setMessage} placeholder={t('tribes:requestMessage')} aria-label={t('tribes:requestMessage')} maxLength={500} />
            ) : null}
            <Button loading={join.isPending} onPress={() => join.mutate(message.trim() || undefined)}>
              <Text>{tribe.join_policy === 'approval' ? t('tribes:requestToJoin') : t('tribes:join')}</Text>
            </Button>
          </View>
        ) : null}
        {!isMember && tribe.join_policy === 'invite' && me.status !== 'banned' ? <Text variant="muted">{t('tribes:inviteOnlyHint')}</Text> : null}
        {me.status === 'banned' ? <Text variant="muted">{t('tribes:banned')}</Text> : null}
        {me.status === 'requested' ? (
          <View className="gap-2">
            <Text>{t('tribes:requested')}</Text>
            <Button variant="outline" onPress={() => leave.mutate(undefined)} loading={leave.isPending}>
              <Text>{t('common:actions.cancel')}</Text>
            </Button>
          </View>
        ) : null}
        {error ? (
          <Text role="alert" className="text-destructive">
            {t(errorMessageKey(error))}
          </Text>
        ) : null}
      </View>

      {(isLeader || isMod) && requests.length ? <Requests tribeId={tribe.id} requests={requests} /> : null}

      {isMember && orgId ? (
        <Card>
          <View className="flex-row items-center justify-between">
            <Text variant="h3">{t('tribes:activities')}</Text>
          </View>
          {feed.isLoading ? <LoadingScreen /> : activities.length === 0 ? <Text variant="muted">{t('tribes:noActivities')}</Text> : null}
          {activities.map((a) => (
            <ActivityCard key={a.id} item={a} now={feed.now} />
          ))}
        </Card>
      ) : null}

      {(isLeader || isMod) && orgId ? <AddMembers data={data} orgId={orgId} /> : null}

      {orgId || isMember ? (
        <Members
          data={data}
          members={active}
          reportPerson={orgId ? {
            currentUserId: me.userId,
            selectedUserId: reportingUserId,
            onSelect: (userId) => {
              userReport.reset();
              setReportingUserId(userId);
            },
            onCancel: () => setReportingUserId(null),
            onSubmit: (userId, reason) => userReport.mutate({ orgId, subjectType: 'user', subjectId: userId, reason }),
            loading: userReport.isPending,
            error: userReport.error,
            done: userReport.isSuccess,
          } : undefined}
        />
      ) : null}

      {orgId ? (
        <ReportForm
          label={t('tribes:report')}
          loading={report.isPending}
          error={report.error}
          done={report.isSuccess}
          onSubmit={(reason) => report.mutate({ orgId, subjectType: 'tribe', subjectId: tribe.id, reason })}
        />
      ) : null}
    </Screen>
  );
}

function Requests({ tribeId, requests }: { tribeId: string; requests: TribeMember[] }) {
  const { t } = useTranslation(['tribes', 'errors']);
  const decide = useDecideTribeRequest(tribeId);
  return (
    <Card>
      <Text variant="h3">
        {t('tribes:requestsTitle')} ({requests.length})
      </Text>
      {requests.map((r) => (
        <View key={r.userId} className="gap-1 border-b border-border pb-2">
          <View className="flex-row items-center gap-2">
            <Text wrapLongWords className="flex-1">{r.displayName}</Text>
            <Button size="sm" onPress={() => decide.mutate({ userId: r.userId, accept: true })}>
              <Text>{t('tribes:accept')}</Text>
            </Button>
            <Button size="sm" variant="outline" onPress={() => decide.mutate({ userId: r.userId, accept: false })}>
              <Text>{t('tribes:decline')}</Text>
            </Button>
          </View>
          {r.message ? <Text variant="muted">“{r.message}”</Text> : null}
        </View>
      ))}
      {decide.error ? (
        <Text role="alert" className="text-destructive">
          {t(errorMessageKey(decide.error))}
        </Text>
      ) : null}
    </Card>
  );
}

function Members({
  data,
  members,
  reportPerson,
}: {
  data: TribeDetail;
  members: TribeMember[];
  reportPerson?: Omit<Parameters<typeof ReportablePerson>[0], 'userId' | 'displayName'>;
}) {
  const { t } = useTranslation(['tribes', 'errors']);
  const setRole = useSetTribeRole(data.tribe.id);
  const remove = useRemoveTribeMember(data.tribe.id);
  const transfer = useTransferLeadership(data.tribe.id);
  const { scheme } = useTheme();
  const [confirmation, setConfirmation] = useState<{
    variant?: 'outline';
    onConfirm: () => void;
  } | null>(null);
  const isLeader = data.me.role === 'leader';
  const isMod = data.me.role === 'moderator';
  const error = setRole.error ?? remove.error ?? transfer.error;

  return (
    <Card>
      <Text variant="h3">{t('tribes:membersTitle')}</Text>
      {members.map((m) => {
        const canManage = m.userId !== data.me.userId && m.role !== 'leader' && (isLeader || (isMod && m.role === 'member'));
        return (
          <View key={m.userId} className="gap-2 border-b border-border pb-2">
            <View className="flex-row items-center gap-2">
              <ReportablePerson userId={m.userId} displayName={m.displayName} {...reportPerson} />
              {m.role !== 'member' ? (
                <Badge variant="secondary">
                  <Text>{t(`tribes:roles.${m.role}`)}</Text>
                </Badge>
              ) : null}
              {canManage ? (
                <AnchoredMenu
                  menuWidth={240}
                  renderTrigger={({ open, onPress }) => (
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={t('tribes:memberActions', { name: m.displayName })}
                      aria-expanded={open}
                      onPress={onPress}
                    >
                      <Ellipsis size={20} color={palette[scheme].foreground} />
                    </Button>
                  )}
                >
                  {(closeMenu) => (
                    <View className="gap-1">
                      {isLeader ? (
                        <>
                          <Button variant="ghost" className="justify-start" onPress={() => {
                            closeMenu();
                            setRole.mutate({ userId: m.userId, role: m.role === 'moderator' ? 'member' : 'moderator' });
                          }}>
                            <Text>{m.role === 'moderator' ? t('tribes:makeMember') : t('tribes:makeModerator')}</Text>
                          </Button>
                          <Button variant="ghost" className="justify-start" onPress={() => {
                            closeMenu();
                            setConfirmation({ variant: 'outline', onConfirm: () => transfer.mutate(m.userId) });
                          }}>
                            <Text>{t('tribes:makeLeader')}</Text>
                          </Button>
                        </>
                      ) : null}
                      <Button variant="destructiveOutline" className="justify-start" onPress={() => {
                        closeMenu();
                        setConfirmation({ onConfirm: () => remove.mutate({ userId: m.userId, ban: false }) });
                      }}>
                        <Text>{t('tribes:remove')}</Text>
                      </Button>
                      <Button variant="destructiveOutline" className="justify-start" onPress={() => {
                        closeMenu();
                        setConfirmation({ onConfirm: () => remove.mutate({ userId: m.userId, ban: true }) });
                      }}>
                        <Text>{t('tribes:ban')}</Text>
                      </Button>
                    </View>
                  )}
                </AnchoredMenu>
              ) : null}
            </View>
          </View>
        );
      })}
      {confirmation ? (
        <ConfirmDialog
          variant={confirmation.variant}
          onCancel={() => setConfirmation(null)}
          onConfirm={() => {
            setConfirmation(null);
            confirmation.onConfirm();
          }}
        />
      ) : null}
      {error ? (
        <Text role="alert" className="text-destructive">
          {t(errorMessageKey(error))}
        </Text>
      ) : null}
    </Card>
  );
}

function AddMembers({ data, orgId }: { data: TribeDetail; orgId: string }) {
  const { t } = useTranslation('tribes');
  const add = useAddTribeMembers(data.tribe.id);

  return (
    <MemberSelectionMenu
      orgId={orgId}
      label={t('addMembers')}
      exclude={data.members.filter((member) => member.status === 'active').map((member) => member.userId)}
      pending={add.isPending}
      error={add.error}
      onSubmit={(selected, onSuccess) => add.mutate(selected, { onSuccess })}
    />
  );
}
