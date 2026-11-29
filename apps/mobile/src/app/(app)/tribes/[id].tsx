import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, View } from 'react-native';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ellipsis, LogOut, MessageCircle, Pencil, Plus, Trash2 } from 'lucide-react-native';

import { Badge, Button, Card, CardHeader, CardRows, CardTitle, Input, palette, Text } from '@organizer/ui';
import { AnchoredMenu } from '@/components/anchored-menu';
import { ActivityCard } from '@/components/activity-card';
import { BottomActionBar } from '@/components/bottom-action-bar';
import { ConfirmButton, ConfirmDialog } from '@/components/confirm-button';
import { LoadingScreen } from '@/components/loading-screen';
import { SubHeader } from '@/components/main-screen';
import { MemberSelectionMenu } from '@/components/member-selection-menu';
import { ReportForm, ReportablePerson } from '@/components/report-form';
import { PageTitle, Screen } from '@/components/screen';
import { CoverImage } from '@/components/cover-image';
import { SubjectThumbnail } from '@/components/subject-thumbnail';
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
  const canJoin = !isMember && me.status !== 'requested' && me.status !== 'banned' && tribe.join_policy !== 'invite';
  const showInviteHint = !isMember && tribe.join_policy === 'invite' && me.status !== 'banned';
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
                  <LogOut size={18} color={palette[scheme].destructive} style={{ transform: [{ rotate: '180deg' }] }} />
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
        <Card className="gap-4">
          <CoverImage cover={tribe.cover_path} className="aspect-[2.4] rounded-2xl" />
          <CardHeader divided className="flex-row items-center gap-3">
            {!tribe.cover_path ? <SubjectThumbnail kind="tribe" className="h-14 w-14" /> : null}
            <View className="min-w-0 flex-1 gap-1">
              <Text variant="muted">{t('tribes:groupName')}</Text>
              <PageTitle>{tribe.name}</PageTitle>
            </View>
          </CardHeader>
          {tribe.description ? (
            <View className="gap-1">
              <Text variant="muted">{t('tribes:groupDescription')}</Text>
              <Text wrapLongWords>{tribe.description}</Text>
            </View>
          ) : null}
          <View className="gap-1">
            <Text variant="muted">{t('tribes:visibilityLabel')}</Text>
            <Text>{t(tribe.is_listed ? 'tribes:listed' : 'tribes:unlisted')}</Text>
          </View>
          <View className="gap-1">
            <Text variant="muted">{t('tribes:joinPolicyLabel')}</Text>
            <Text>{t(`tribes:joinPolicy.${tribe.join_policy}`)}</Text>
          </View>
          {me.role ? (
            <View className="gap-1">
              <Text variant="muted">{t('tribes:myRoleLabel')}</Text>
              <Badge variant="secondary" className="bg-feature px-3 py-1">
                <Text className="text-sm">{t(`tribes:roles.${me.role}`)}</Text>
              </Badge>
            </View>
          ) : null}
        </Card>
      )}

      {canJoin || showInviteHint || me.status === 'banned' || me.status === 'requested' || error ? (
        <View className="gap-2">
          {canJoin ? (
            <View className="gap-2">
              {tribe.join_policy === 'approval' ? (
                <Input value={message} onChangeText={setMessage} placeholder={t('tribes:requestMessage')} aria-label={t('tribes:requestMessage')} maxLength={500} />
              ) : null}
              <Button loading={join.isPending} onPress={() => join.mutate(message.trim() || undefined)}>
                <Text>{tribe.join_policy === 'approval' ? t('tribes:requestToJoin') : t('tribes:join')}</Text>
              </Button>
            </View>
          ) : null}
          {showInviteHint ? <Text variant="muted">{t('tribes:inviteOnlyHint')}</Text> : null}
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
      ) : null}

      {(isLeader || isMod) && requests.length ? <Requests tribeId={tribe.id} requests={requests} /> : null}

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

      {(isLeader || isMod) && orgId ? <AddMembers data={data} orgId={orgId} /> : null}

      {!editing && isMember && orgId ? (
        <View className="gap-4">
          <CardTitle divided className="text-xl">{t('tribes:activities')}</CardTitle>
          {feed.isLoading ? <LoadingScreen /> : activities.length === 0 ? (
            <Card><Text variant="muted">{t('tribes:noActivities')}</Text></Card>
          ) : null}
          <CardRows>
            {activities.map((a) => (
              <ActivityCard key={a.id} item={a} now={feed.now} />
            ))}
          </CardRows>
        </View>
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
      <CardTitle divided className="text-xl">
        {t('tribes:requestsTitle')} ({requests.length})
      </CardTitle>
      <CardRows>
        {requests.map((r) => (
          <View key={r.userId} className="gap-1">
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
      </CardRows>
      {decide.error ? (
        <Text role="alert" className="text-destructive">
          {t(errorMessageKey(decide.error))}
        </Text>
      ) : null}
    </Card>
  );
}

const VISIBLE_MEMBER_ROWS = 7;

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
  const [visibleRowsHeight, setVisibleRowsHeight] = useState<number>();
  const [confirmation, setConfirmation] = useState<{
    variant?: 'outline';
    onConfirm: () => void;
  } | null>(null);
  const isLeader = data.me.role === 'leader';
  const isMod = data.me.role === 'moderator';
  const error = setRole.error ?? remove.error ?? transfer.error;
  const scrollable = members.length > VISIBLE_MEMBER_ROWS;

  return (
    <Card>
      <CardTitle divided className="text-xl">{t('tribes:membersTitle', { count: members.length })}</CardTitle>
      <ScrollView
        nestedScrollEnabled
        scrollEnabled={scrollable}
        showsVerticalScrollIndicator={scrollable}
        style={scrollable ? { maxHeight: visibleRowsHeight } : undefined}
      >
        <CardRows>
          {members.map((m, index) => {
            const canManage = m.userId !== data.me.userId && m.role !== 'leader' && (isLeader || (isMod && m.role === 'member'));
            return (
              <View
                key={m.userId}
                className="gap-2"
                onLayout={index === VISIBLE_MEMBER_ROWS - 1 ? ({ nativeEvent: { layout } }) => {
                  setVisibleRowsHeight(layout.y + layout.height);
                } : undefined}
              >
                <View className="flex-row items-center gap-2">
                  <ReportablePerson
                    userId={m.userId}
                    displayName={m.displayName}
                    {...reportPerson}
                    nameAccessory={m.role !== 'member' ? (
                      <Badge variant="secondary" className="self-center">
                        <Text>{t(`tribes:roles.${m.role}`)}</Text>
                      </Badge>
                    ) : null}
                  />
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
                      renderFooter={(closeMenu) => (
                        <>
                          <Button variant="destructiveOutline" onPress={() => {
                            closeMenu();
                            setConfirmation({ onConfirm: () => remove.mutate({ userId: m.userId, ban: false }) });
                          }}>
                            <Text className="text-center">{t('tribes:remove')}</Text>
                          </Button>
                          <Button variant="destructiveOutline" onPress={() => {
                            closeMenu();
                            setConfirmation({ onConfirm: () => remove.mutate({ userId: m.userId, ban: true }) });
                          }}>
                            <Text className="text-center">{t('tribes:ban')}</Text>
                          </Button>
                        </>
                      )}
                    >
                      {(closeMenu) => isLeader ? (
                        <View className="gap-1">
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
                        </View>
                      ) : null}
                    </AnchoredMenu>
                  ) : null}
                </View>
              </View>
            );
          })}
        </CardRows>
      </ScrollView>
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
