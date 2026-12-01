import StudioScreen from './studio';
import { useStudio } from '@/lib/studio';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { platformActivityTypes } from '@organizer/schemas';
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle, Text } from '@organizer/ui';
import { ActivityCard } from '@/components/activity-card';
import { ListControls, type SortDirection } from '@/components/list-controls';
import { DirectoryList } from '@/components/directory-list';
import { LoadingScreen } from '@/components/loading-screen';
import { MainScreen } from '@/components/main-screen';
import { useFeed, type ActivitySection, type FeedItem } from '@/lib/activities';
import { errorMessageKey } from '@/lib/errors';
import { useMyOrg } from '@/lib/org';

function sectionOf(item: FeedItem, now: Date): ActivitySection {
  if (!item.startsAt) return 'noDate';
  const start = new Date(item.startsAt);
  if (start <= now) return 'happeningNow';
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);
  if (start <= endOfToday) return 'today';
  if (start.getTime() - now.getTime() <= 7 * 24 * 3600_000) return 'thisWeek';
  return 'later';
}

const datedSections: ActivitySection[] = ['happeningNow', 'today', 'thisWeek', 'later'];
const sectionOrder: ActivitySection[] = [...datedSections, 'noDate'];

const sectionTitle: Record<ActivitySection, string> = {
  happeningNow: 'home:happeningNow',
  today: 'home:today',
  thisWeek: 'home:thisWeek',
  later: 'activities:feed.later',
  noDate: 'activities:feed.noDate',
};

export default function Home() {
  const { t } = useTranslation(['home', 'activities', 'activityTypes', 'settings', 'common', 'errors']);
  const [filter, setFilter] = useState<ActivitySection | 'all' | 'created'>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortDirection>('asc');
  const org = useMyOrg();
  const studio = useStudio(org.data?.id);
  const feed = useFeed(org.data?.id, { search, filter, sort });

  if (org.isLoading) return <LoadingScreen />;

  if (studio.data) return <StudioScreen/>;
  const now = new Date(feed.now);
  const sections = new Map<ActivitySection | 'created' | 'joined', FeedItem[]>();
  for (const item of feed.data ?? []) {
    const key = item.isHost ? 'created'
      : item.myStatus === 'going' ? 'joined'
      : filter === 'all' || filter === 'created' ? sectionOf(item, now) : filter;
    const items = sections.get(key);
    if (items) items.push(item);
    else sections.set(key, [item]);
  }
  const order = sort === 'asc' ? sectionOrder : [...datedSections].reverse().concat('noDate');
  const categories = [
    { key: 'created', title: t('common:listControls.createdByMe'), data: sections.get('created') },
    { key: 'joined', title: t('activities:feed.joined'), data: sections.get('joined') },
    ...order.map((key) => ({ key, title: t(sectionTitle[key]), data: sections.get(key) })),
  ];

  const canCreate = !!org.data;
  const loadMore = feed.hasNextPage && !feed.isFetching
    ? () => void feed.fetchNextPage({ cancelRefetch: false })
    : undefined;

  return (
    <MainScreen
      title={t('home:title')}
      customScroll
      searchToolbar
      toolbar={<ListControls search={search} onSearch={setSearch} filter={filter} onFilter={setFilter} sort={sort} onSort={setSort} filters={[
        { value: 'all', label: t('common:listControls.all') },
        { value: 'created', label: t('common:listControls.createdByMe') },
        ...sectionOrder.map((value) => ({ value, label: t(sectionTitle[value]) })),
      ]} />}
      floatingAction={canCreate ? { href: '/(app)/activities/new', label: t('common:actions.addActivity') } : undefined}
    >
      <DirectoryList
        stickySectionHeaders
        key={JSON.stringify([org.data?.id, filter, sort, search])}
        sections={categories.flatMap(({ key, title, data }) => data?.length ? [{ key, title, data }] : [])}
        renderItem={(item) => <ActivityCard item={item} now={feed.now} />}
        refreshing={feed.isRefetching}
        onRefresh={canCreate ? () => void feed.refetch() : undefined}
        onLoadMore={loadMore}
        loadingMore={feed.isFetchingNextPage}
        loadMoreFailed={feed.isFetchNextPageError}
        hasFloatingAction={canCreate}
        empty={feed.isLoading ? <LoadingScreen /> : feed.error ? (
          <Card>
            <Text role="alert">{t(errorMessageKey(feed.error))}</Text>
            <Button variant="outline" onPress={() => void feed.refetch()}>
              <Text>{t('common:actions.retry')}</Text>
            </Button>
          </Card>
        ) : search || filter !== 'all' ? (
          <Card><Text variant="muted">{t('common:listControls.noResults')}</Text></Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>{t('home:emptyTitle')}</CardTitle>
              <CardDescription>{org.data ? t('home:emptyBody') : t('home:noOrganization')}</CardDescription>
            </CardHeader>
            <View className="flex-row flex-wrap gap-2">
              {platformActivityTypes.map((type) => (
                <Badge key={type.key} variant="outline">
                  <Text>{t(`activityTypes:${type.key}.name`)}</Text>
                </Badge>
              ))}
            </View>
          </Card>
        )}
      />
    </MainScreen>
  );
}
