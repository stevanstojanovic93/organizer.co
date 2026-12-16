import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Archive, ArrowLeft } from 'lucide-react-native';
import { Badge, Button, Card, CardFooter, palette, Text } from '@organizer/ui';

import { BuildingIssueStatusBadge } from '@/components/building-issue-status-badge';
import { FeedbackToast } from '@/components/feedback-toast';
import { ListControls } from '@/components/list-controls';
import { MainScreen } from '@/components/main-screen';
import { type BuildingIssuePreview, type BuildingPriority, useBuildingIssuePhoto, useBuildingIssues } from '@/lib/building';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { UserAvatar } from '@/components/user-avatar';
import { useTheme } from '@/providers/theme-provider';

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
                    name={name} size={56} presenceSize={0} frameClassName="border-foreground/35 dark:border-foreground/35" />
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
            <View className="flex-row flex-wrap items-center gap-2">
              <Badge variant={issue.priority === 'critical' ? 'destructive' : 'outline'}>
                <Text>{t(`building.${issue.priority}`)}</Text>
              </Badge>
              <BuildingIssueStatusBadge status={issue.status} />
            </View>
            <Text variant="muted">{formatDateTime(issue.created_at)}</Text>
          </CardFooter>
        </Card>
      </Pressable>
    </Link>
  );
}

export default function BuildingIssues() {
  const { t } = useTranslation(['common', 'errors']);
  const { scheme } = useTheme();
  const { submitted, view } = useLocalSearchParams<{ submitted?: string; view?: string }>();
  const archived = view === 'archive';
  const [priority, setPriority] = useState<'all' | BuildingPriority>('all');
  const [search, setSearch] = useState('');
  const [showConfirmation, setShowConfirmation] = useState(submitted === '1');
  const issues = useBuildingIssues(
    archived || priority === 'all' ? undefined : priority,
    archived ? 'resolved' : 'open',
    archived ? '' : search,
  );
  const HeaderIcon = archived ? ArrowLeft : Archive;
  const archiveActionLabel = archived ? t('common:building.issues') : t('common:building.issueArchive');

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
  const emptyMessage = archived ? 'common:building.noArchivedIssues'
    : search ? 'common:listControls.noResults'
    : priority === 'all' ? 'common:building.noIssues' : 'common:building.noIssuesForPriority';

  return (
    <View className="relative flex-1">
      <MainScreen
        title={t(archived ? 'common:building.issueArchive' : 'common:building.issues')}
        compactAction={(
          <Link
            href={archived ? '/building/issues' : { pathname: '/building/issues', params: { view: 'archive' } }}
            push={!archived}
            replace={archived}
            asChild
          >
            <Button role="link" variant="outline" size="icon" accessibilityLabel={archiveActionLabel}>
              <HeaderIcon size={18} color={palette[scheme].foreground} aria-hidden />
            </Button>
          </Link>
        )}
        searchToolbar={!archived}
        toolbar={!archived ? (
          <ListControls<'all' | BuildingPriority>
            search={search} onSearch={setSearch} searchLabel={t('common:building.searchIssues')}
            filter={priority} onFilter={setPriority} showFilterLabel
            filters={[
              { value: 'all', label: t('common:building.allIssues') },
              { value: 'critical', label: t('common:building.criticalIssues') },
              { value: 'medium', label: t('common:building.mediumIssues') },
              { value: 'low', label: t('common:building.low') },
            ]} />
        ) : undefined}
        refreshing={issues.isRefetching}
        onRefresh={() => void issues.refetch()}
      >
        {issues.error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(issues.error))}</Text> : null}
        {issues.isPending ? <Text role="status">{t('common:states.loading')}</Text> : null}
        {issues.isSuccess && items.length === 0 ? (
          <Text variant="muted">{t(emptyMessage)}</Text>
        ) : null}
        <View className="gap-4">
          {items.map((issue) => <IssuePreview key={issue.id} issue={issue} />)}
        </View>
        {issues.hasNextPage ? (
          <Button variant="outline" loading={issues.isFetchingNextPage} onPress={() => void issues.fetchNextPage()}>
            <Text>{t('common:building.loadMore')}</Text>
          </Button>
        ) : null}
      </MainScreen>
      {showConfirmation ? <FeedbackToast message={t('common:building.submitted')} bottomOffset={76} /> : null}
    </View>
  );
}
