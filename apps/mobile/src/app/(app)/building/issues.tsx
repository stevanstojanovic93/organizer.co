import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Card, CardFooter, CardTitle, Text } from '@organizer/ui';

import { FeedbackToast } from '@/components/feedback-toast';
import { SegmentedControl } from '@/components/segmented-control';
import { MainScreen } from '@/components/main-screen';
import { type BuildingIssuePreview, useBuildingIssuePhoto, useBuildingIssues } from '@/lib/building';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { UserAvatar } from '@/components/user-avatar';

function IssuePreview({ issue }: { issue: BuildingIssuePreview }) {
  const { t } = useTranslation('common');
  const name = issue.reporter?.display_name || undefined;
  const photo = useBuildingIssuePhoto(issue.photo_path);

  return (
    <Link href={{ pathname: '/building/issues/[id]', params: { id: issue.id } }} asChild>
      <Pressable role="link" className="rounded-lg active:opacity-75 web:focus-visible:ring-2 web:focus-visible:ring-ring">
        <Card className="gap-3 bg-white dark:border-input dark:bg-muted">
          <View className="flex-row items-start gap-3">
            <View className="min-w-0 flex-1 gap-1">
              <View className="flex-row items-center gap-2">
                <View aria-hidden>
                  <UserAvatar userId={issue.reporter_id ?? ''} path={issue.reporter?.avatar_path ?? null}
                    name={name} size={28} presenceSize={0} />
                </View>
                <Text variant="muted" numberOfLines={1} className="min-w-0 flex-1">
                  {name ?? t('building.unknownReporter')}
                </Text>
              </View>
              {issue.title ? <Text wrapLongWords className="font-semibold">{issue.title}</Text> : null}
            <Text wrapLongWords numberOfLines={3} ellipsizeMode="tail">{issue.description}</Text>
            </View>
            {photo.data ? (
              <Image source={{ uri: photo.data }} className="h-16 w-16 shrink-0 rounded-md bg-muted" />
            ) : null}
          </View>
          <CardFooter className="flex-wrap justify-between border-t border-border pt-3 dark:border-input">
            <Badge variant={issue.priority === 'critical' ? 'destructive' : 'secondary'}>
              <Text>{t(`building.${issue.priority}`)}</Text>
            </Badge>
            <Text variant="muted">{formatDateTime(issue.created_at)}</Text>
          </CardFooter>
        </Card>
      </Pressable>
    </Link>
  );
}

export default function BuildingIssues() {
  const { t } = useTranslation(['common', 'errors']);
  const { submitted } = useLocalSearchParams<{ submitted?: string }>();
  const [priority, setPriority] = useState<'all' | 'critical' | 'medium'>('all');
  const [showConfirmation, setShowConfirmation] = useState(submitted === '1');
  const issues = useBuildingIssues(priority === 'all' ? undefined : priority);

  useEffect(() => {
    if (submitted !== '1') return;
    const frame = requestAnimationFrame(() => {
      setShowConfirmation(true);
      router.setParams({ submitted: '' });
    });
    return () => cancelAnimationFrame(frame);
  }, [submitted]);

  useEffect(() => {
    if (!showConfirmation) return;
    const timeout = setTimeout(() => setShowConfirmation(false), 3500);
    return () => clearTimeout(timeout);
  }, [showConfirmation]);
  const items = issues.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <View className="relative flex-1">
      <MainScreen title={t('common:building.issues')} refreshing={issues.isRefetching}
        onRefresh={() => void issues.refetch()}>
        <Card>
          <CardTitle divided>{t('common:building.issues')}</CardTitle>
          <SegmentedControl value={priority} onChange={setPriority} label={t('common:building.priority')}
            options={[
              { value: 'all', label: t('common:building.allIssues') },
              { value: 'critical', label: t('common:building.criticalIssues') },
              { value: 'medium', label: t('common:building.mediumIssues') },
            ]} />
          {issues.error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(issues.error))}</Text> : null}
          {issues.isPending ? <Text role="status">{t('common:states.loading')}</Text> : null}
          {issues.isSuccess && items.length === 0 ? (
            <Text variant="muted">{t(priority === 'all' ? 'common:building.noIssues' : 'common:building.noIssuesForPriority')}</Text>
          ) : null}
          <View className="gap-3">
            {items.map((issue) => <IssuePreview key={issue.id} issue={issue} />)}
          </View>
          {issues.hasNextPage ? (
            <Button variant="outline" loading={issues.isFetchingNextPage} onPress={() => void issues.fetchNextPage()}>
              <Text>{t('common:building.loadMore')}</Text>
            </Button>
          ) : null}
        </Card>
      </MainScreen>
      {showConfirmation ? <FeedbackToast message={t('common:building.submitted')} bottomOffset={76} /> : null}
    </View>
  );
}
