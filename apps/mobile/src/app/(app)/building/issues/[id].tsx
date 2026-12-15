import { Image, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Badge, Card, CardFooter, CardHeader, CardTitle, Text } from '@organizer/ui';

import { BottomNav } from '@/components/bottom-nav';
import { ConfirmButton } from '@/components/confirm-button';
import { SubHeader } from '@/components/main-screen';
import { Screen } from '@/components/screen';
import { UserAvatar } from '@/components/user-avatar';
import { useBuildingIssue, useBuildingIssuePhoto, useResolveBuildingIssue } from '@/lib/building';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { useMyOrg } from '@/lib/org';

export default function BuildingIssueDetail() {
  const { t } = useTranslation(['common', 'errors']);
  const { id } = useLocalSearchParams<{ id: string }>();
  const org = useMyOrg();
  const issue = useBuildingIssue(id);
  const photo = useBuildingIssuePhoto(issue.data?.photo_path ?? null);
  const resolve = useResolveBuildingIssue();
  const canResolve = org.data?.role === 'owner' || org.data?.role === 'admin';
  const report = issue.data;
  const reporterName = report?.reporter?.display_name || undefined;
  const error = issue.error ?? resolve.error;
  const title = t('common:building.issueDetails');

  return (
    <Screen header={<SubHeader title={title} fallback="/building/issues" />} footer={<BottomNav />}
      refreshing={issue.isRefetching} onRefresh={() => void issue.refetch()}>
      {issue.isPending ? <Text role="status">{t('common:states.loading')}</Text> : null}
      {error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(error))}</Text> : null}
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
          {photo.data ? (
            <Image source={{ uri: photo.data }} resizeMode="contain"
              accessibilityLabel={t('common:building.issuePhoto')}
              className="aspect-square w-full max-w-[480px] rounded-md bg-muted" />
          ) : photo.isError ? <Text variant="muted">{t('common:building.photoUnavailable')}</Text> : null}
          {canResolve && !report.resolved_at ? (
            <ConfirmButton variant="outline" message={t('common:building.resolveConfirm')}
              loading={resolve.isPending} onConfirm={() => resolve.mutate(report.id)}>
              <Text>{t('common:building.resolve')}</Text>
            </ConfirmButton>
          ) : null}
          <CardFooter className="flex-wrap justify-between border-t border-border pt-3">
            <View className="flex-row flex-wrap items-center gap-2">
              <Badge variant={report.priority === 'critical' ? 'destructive' : 'secondary'}>
                <Text>{t(`common:building.${report.priority}`)}</Text>
              </Badge>
              {report.resolved_at ? <Text variant="muted">{t('common:building.resolved')}</Text> : null}
            </View>
            <Text variant="muted">{formatDateTime(report.created_at)}</Text>
          </CardFooter>
        </Card>
      ) : null}
    </Screen>
  );
}
