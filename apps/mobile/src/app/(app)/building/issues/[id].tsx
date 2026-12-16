import { useState } from 'react';
import { Image, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Card, CardFooter, CardHeader, CardTitle, Input, Text } from '@organizer/ui';

import { BottomNav } from '@/components/bottom-nav';
import { BuildingIssueStatusBadge } from '@/components/building-issue-status-badge';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { SubHeader } from '@/components/main-screen';
import { Screen } from '@/components/screen';
import { UserAvatar } from '@/components/user-avatar';
import {
  buildingOrgId,
  useBuildingIssue,
  useBuildingIssuePhoto,
  useSetBuildingIssueStatus,
  type BuildingIssueStatus,
} from '@/lib/building';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { useMemberships } from '@/lib/org';

export default function BuildingIssueDetail() {
  const { t } = useTranslation(['common', 'errors']);
  const { id } = useLocalSearchParams<{ id: string }>();
  const memberships = useMemberships();
  const issue = useBuildingIssue(id);
  const photo = useBuildingIssuePhoto(issue.data?.photo_path ?? null);
  const canEditStatus = memberships.data?.some((membership) =>
    membership.id === buildingOrgId && membership.status === 'active' && membership.role === 'owner',
  );
  const report = issue.data;
  const reporterName = report?.reporter?.display_name || undefined;
  const title = t('common:building.issueDetails');

  return (
    <Screen header={<SubHeader title={title} fallback="/building/issues" />} footer={<BottomNav />}
      refreshing={issue.isRefetching} onRefresh={() => void issue.refetch()}>
      {issue.isPending ? <Text role="status">{t('common:states.loading')}</Text> : null}
      {issue.error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(issue.error))}</Text> : null}
      {report ? (
        <Card className="gap-6">
          <CardHeader divided className="flex-row items-center gap-3">
            <View aria-hidden>
              <UserAvatar userId={report.reporter_id ?? ''} path={report.reporter?.avatar_path ?? null}
                name={reporterName} size={36} presenceSize={0} />
            </View>
            <CardTitle className="min-w-0 flex-1">{reporterName ?? t('common:building.unknownReporter')}</CardTitle>
          </CardHeader>
          {report.title ? <Text wrapLongWords className="font-semibold">{report.title}</Text> : null}
          <Text wrapLongWords>{report.description}</Text>
          {report.status === 'blocked' && report.blocking_reason ? (
            <Card className="gap-2 rounded-md border-destructive bg-destructive p-3">
              <CardTitle divided className="border-destructive-foreground/30 pb-2 text-base text-destructive-foreground">
                {t('common:building.blockingReasonHeading')}
              </CardTitle>
              <Text wrapLongWords className="text-destructive-foreground">{report.blocking_reason}</Text>
            </Card>
          ) : null}
          {photo.data ? (
            <Image source={{ uri: photo.data }} resizeMode="contain"
              accessibilityLabel={t('common:building.issuePhoto')}
              className="aspect-square w-full max-w-[480px] rounded-md bg-muted" />
          ) : photo.isError ? <Text variant="muted">{t('common:building.photoUnavailable')}</Text> : null}
          {canEditStatus ? (
            <IssueStatusEditor key={report.id} id={report.id} status={report.status} savedReason={report.blocking_reason} />
          ) : null}
          <CardFooter className="flex-wrap justify-between border-t border-border pt-3">
            <View className="flex-row flex-wrap items-center gap-2">
              <Badge variant={report.priority === 'critical' ? 'destructive' : 'outline'}>
                <Text>{t(`common:building.${report.priority}`)}</Text>
              </Badge>
              <BuildingIssueStatusBadge status={report.status} />
            </View>
            <Text variant="muted">{formatDateTime(report.created_at)}</Text>
          </CardFooter>
        </Card>
      ) : null}
    </Screen>
  );
}

const statusOptions = ['todo', 'in_progress', 'resolved', 'blocked'] as const;

function IssueStatusEditor({ id, status, savedReason }: { id: string; status: BuildingIssueStatus; savedReason: string | null }) {
  const { t } = useTranslation(['common', 'errors']);
  const update = useSetBuildingIssueStatus();
  const [reasonDraft, setReasonDraft] = useState<string | null>(null);
  const showReason = status === 'blocked' || reasonDraft !== null;
  const reason = reasonDraft ?? savedReason ?? '';
  const statusLabel = t('common:building.markIssueAs');
  const reasonLabel = t('common:building.blockingReason');

  return (
    <View className="gap-6 border-t border-border pt-3">
      <View className="gap-2">
        <Text variant="label">{statusLabel}</Text>
        <ChoiceDropdown<BuildingIssueStatus>
          label={statusLabel}
          value={showReason ? 'blocked' : status}
          required
          options={statusOptions.map((value) => ({ value, label: t(`common:building.issueStatuses.${value}`) }))}
          onChange={(value) => {
            if (!value || update.isPending) return;
            update.reset();
            if (value === 'blocked') {
              if (!showReason) setReasonDraft('');
              return;
            }
            setReasonDraft(null);
            if (value !== status) update.mutate({ id, status: value });
          }}
        />
      </View>
      {showReason ? (
        <>
          <View className="gap-2">
            <Text variant="label">{reasonLabel}</Text>
            <Input accessibilityLabel={reasonLabel} multiline numberOfLines={3} textAlignVertical="top"
              className="h-auto min-h-24 py-2 leading-6" maxLength={4000}
              editable={!update.isPending}
              value={reason} onChangeText={setReasonDraft} />
          </View>
          <Button disabled={!reason.trim() || (status === 'blocked' && reason.trim() === savedReason)}
            loading={update.isPending} onPress={() => {
              update.mutate({ id, status: 'blocked', blockingReason: reason.trim() }, {
                onSuccess: () => setReasonDraft(null),
              });
            }}>
            <Text>{t('common:actions.save')}</Text>
          </Button>
        </>
      ) : null}
      {update.error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(update.error))}</Text> : null}
    </View>
  );
}
