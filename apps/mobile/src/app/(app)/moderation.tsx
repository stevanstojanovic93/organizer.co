import { View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Badge, Button, Card, Text } from '@organizer/ui';
import { ConfirmButton } from '@/components/confirm-button';
import { LoadingScreen } from '@/components/loading-screen';
import { SubHeader } from '@/components/main-screen';
import { Screen } from '@/components/screen';
import {
  useAdminMembers,
  useArchiveTribe,
  useDecideMember,
  useDismissMessageReport,
  useHandleReport,
  useModeratorDeleteMessage,
  useModeratorRemoveActivity,
  useReportQueue,
  useSetMemberStatus,
  type QueueReport,
} from '@/lib/admin';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { useMemberships, useMyOrg } from '@/lib/org';
import { useSuperowner } from '@/lib/platform';

export default function Moderation() {
  const { t } = useTranslation(['settings', 'errors']);
  const { organizationId } = useLocalSearchParams<{ organizationId?: string }>();
  const org = useMyOrg();
  const memberships = useMemberships();
  const superowner = useSuperowner();
  const platformAccess = !!organizationId && superowner.data === true;
  const requestedOrg = memberships.data?.find((m) => m.id === organizationId && m.status === 'active'
    && (m.role === 'owner' || m.role === 'admin' || m.role === 'moderator'));
  const currentRole = org.data?.role;
  const currentModerator = currentRole === 'owner' || currentRole === 'admin' || currentRole === 'moderator';
  const orgId = platformAccess ? organizationId : organizationId ? requestedOrg?.id : currentModerator ? org.data?.id : undefined;
  const role = organizationId ? requestedOrg?.role : currentRole;
  const isAdmin = platformAccess || role === 'owner' || role === 'admin';
  const queue = useReportQueue(orgId);
  const members = useAdminMembers(orgId);
  const decide = useDecideMember(orgId);

  if (org.isLoading || (organizationId && superowner.isLoading) || queue.isLoading || members.isLoading) return <LoadingScreen />;
  if (!orgId) return <Redirect href="/(app)/profile" />;
  const pending = (members.data ?? []).filter((m) => m.status === 'pending');

  return (
    <Screen header={<SubHeader title={t('settings:moderation.title')} fallback={platformAccess ? '/platform' : '/profile'} />}>

      <Card>
        <Text variant="h3">
          {t('settings:moderation.pending')} ({pending.length})
        </Text>
        {pending.length === 0 ? <Text variant="muted">{t('settings:moderation.noPending')}</Text> : null}
        {pending.map((m) => (
          <View key={m.userId} className="flex-row items-center gap-2">
            <Text wrapLongWords className="flex-1">{m.displayName}</Text>
            <Button size="sm" onPress={() => decide.mutate({ userId: m.userId, approve: true })}>
              <Text>{t('settings:moderation.approve')}</Text>
            </Button>
            <Button size="sm" variant="outline" onPress={() => decide.mutate({ userId: m.userId, approve: false })}>
              <Text>{t('settings:moderation.reject')}</Text>
            </Button>
          </View>
        ))}
        {decide.error ? (
          <Text role="alert" className="text-destructive">
            {t(errorMessageKey(decide.error))}
          </Text>
        ) : null}
      </Card>

      <View className="gap-3">
        <Text variant="h3">
          {t('settings:moderation.reports')} ({queue.data?.length ?? 0})
        </Text>
        {queue.error ? <Text role="alert">{t(errorMessageKey(queue.error))}</Text> : null}
        {queue.data?.length === 0 ? <Text variant="muted">{t('settings:moderation.noReports')}</Text> : null}
        {(queue.data ?? []).map((r) => (
          <ReportCard key={`${r.kind}-${r.id}`} report={r} orgId={orgId} isAdmin={isAdmin} />
        ))}
      </View>
    </Screen>
  );
}

function ReportCard({ report, orgId, isAdmin }: { report: QueueReport; orgId: string | undefined; isAdmin: boolean }) {
  const { t } = useTranslation(['settings', 'errors']);
  const handle = useHandleReport(orgId);
  const dismissMessage = useDismissMessageReport(orgId);
  const deleteMessage = useModeratorDeleteMessage(orgId);
  const removeActivity = useModeratorRemoveActivity(orgId);
  const archiveTribe = useArchiveTribe(orgId);
  const suspend = useSetMemberStatus(orgId);
  const error = handle.error ?? dismissMessage.error ?? deleteMessage.error ?? removeActivity.error ?? archiveTribe.error ?? suspend.error;

  return (
    <Card>
      <View className="flex-row flex-wrap items-center gap-2">
        <Badge variant="outline">
          <Text>{t(`settings:moderation.subject.${report.subjectType}`, { defaultValue: report.subjectType })}</Text>
        </Badge>
        <Text variant="muted" className="text-xs">
          {formatDateTime(report.createdAt)}
        </Text>
      </View>
      {report.messageBody !== undefined ? <Text className="italic">“{report.messageBody}”</Text> : null}
      <Text>{report.reason}</Text>
      <Text variant="muted" wrapLongWords>{t('settings:moderation.reportedBy', { name: report.reporter })}</Text>
      {error ? (
        <Text role="alert" className="text-destructive">
          {t(errorMessageKey(error))}
        </Text>
      ) : null}
      <View className="flex-row flex-wrap gap-2">
        {report.subjectType === 'organization' ? (
          <Button size="sm" variant="outline" onPress={() => router.push({ pathname: '/organizations/[id]', params: { id: report.subjectId } })}>
            <Text>{t('common:nav.organizations')}</Text>
          </Button>
        ) : null}
        {report.subjectType === 'activity' ? (
          <Button size="sm" variant="outline" onPress={() => router.push({ pathname: '/(app)/activities/[id]', params: { id: report.subjectId } })}>
            <Text>{t('settings:moderation.open')}</Text>
          </Button>
        ) : null}
        {report.subjectType === 'tribe' ? (
          <Button size="sm" variant="outline" onPress={() => router.push({ pathname: '/(app)/tribes/[id]', params: { id: report.subjectId } })}>
            <Text>{t('settings:moderation.open')}</Text>
          </Button>
        ) : null}
        {report.subjectType === 'activity' ? (
          <ConfirmButton size="sm" onConfirm={() => removeActivity.mutate({ activityId: report.subjectId, reason: report.reason })}>
            <Text>{t('settings:moderation.removeActivity')}</Text>
          </ConfirmButton>
        ) : null}
        {report.subjectType === 'tribe' ? (
          <ConfirmButton size="sm" onConfirm={() => archiveTribe.mutate({ tribeId: report.subjectId, reason: report.reason })}>
            <Text>{t('settings:moderation.archiveTribe')}</Text>
          </ConfirmButton>
        ) : null}
        {report.subjectType === 'user' && isAdmin ? (
          <ConfirmButton
            size="sm"
            message={t('settings:admin.suspendHint')}
            onConfirm={() =>
              suspend.mutate(
                { userId: report.subjectId, status: 'suspended' },
                { onSuccess: () => handle.mutate({ id: report.id, status: 'actioned' }) },
              )
            }
          >
            <Text>{t('settings:admin.suspend')}</Text>
          </ConfirmButton>
        ) : null}
        {report.kind === 'message' && report.messageId ? (
          <ConfirmButton size="sm" onConfirm={() => deleteMessage.mutate(report.messageId!)}>
            <Text>{t('settings:moderation.deleteMessage')}</Text>
          </ConfirmButton>
        ) : null}
        {report.kind === 'report' ? (
          <Button size="sm" variant="outline" onPress={() => handle.mutate({ id: report.id, status: 'actioned' })}>
            <Text>{t('settings:moderation.actioned')}</Text>
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          onPress={() => (report.kind === 'message' ? dismissMessage.mutate(report.id) : handle.mutate({ id: report.id, status: 'dismissed' }))}
        >
          <Text>{t('settings:moderation.dismiss')}</Text>
        </Button>
      </View>
    </Card>
  );
}
