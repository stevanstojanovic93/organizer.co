import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Card, CardRows, CardTitle, Text } from '@organizer/ui';

import { ConfirmButton } from '@/components/confirm-button';
import { MainScreen } from '@/components/main-screen';
import { useBuildingIssues, useResolveBuildingIssue } from '@/lib/building';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { useMyOrg } from '@/lib/org';

export default function BuildingIssues() {
  const { t } = useTranslation(['common', 'errors']);
  const { submitted } = useLocalSearchParams<{ submitted?: string }>();
  const org = useMyOrg();
  const issues = useBuildingIssues();
  const resolve = useResolveBuildingIssue();
  const canResolve = org.data?.role === 'owner' || org.data?.role === 'admin';
  const items = issues.data?.pages.flatMap((page) => page.items) ?? [];
  const error = issues.error ?? resolve.error;

  return (
    <MainScreen title={t('common:building.issues')} refreshing={issues.isRefetching}
      onRefresh={() => void issues.refetch()}>
      <Card>
        <CardTitle divided>{t('common:building.issues')}</CardTitle>
        {submitted === '1' ? <Text role="status">{t('common:building.submitted')}</Text> : null}
        {error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(error))}</Text> : null}
        {issues.isPending ? <Text role="status">{t('common:states.loading')}</Text> : null}
        {issues.isSuccess && items.length === 0 ? <Text variant="muted">{t('common:building.noIssues')}</Text> : null}
        <CardRows>
          {items.map((issue) => (
            <View key={issue.id} className="gap-3">
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Badge variant={issue.priority === 'critical' ? 'destructive' : 'secondary'}>
                  <Text>{t(`common:building.${issue.priority}`)}</Text>
                </Badge>
                <Text variant="muted">{formatDateTime(issue.created_at)}</Text>
              </View>
              <Text wrapLongWords>{issue.description}</Text>
              {canResolve ? (
                <ConfirmButton variant="outline" message={t('common:building.resolveConfirm')}
                  loading={resolve.isPending && resolve.variables === issue.id} disabled={resolve.isPending}
                  onConfirm={() => resolve.mutate(issue.id)}>
                  <Text>{t('common:building.resolve')}</Text>
                </ConfirmButton>
              ) : null}
            </View>
          ))}
        </CardRows>
        {issues.hasNextPage ? (
          <Button variant="outline" loading={issues.isFetchingNextPage} onPress={() => void issues.fetchNextPage()}>
            <Text>{t('common:building.loadMore')}</Text>
          </Button>
        ) : null}
      </Card>
    </MainScreen>
  );
}
