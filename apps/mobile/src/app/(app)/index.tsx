import { useMyStudioActivitySessions } from '@/lib/studio';
import { SubjectThumbnail } from '@/components/subject-thumbnail';
import { useActivityClock } from '@/lib/activity-clock';
import { formatDate, formatTime } from '@/lib/format';
import { useState } from 'react';
import { View } from 'react-native';
import { CalendarDays, Clock } from 'lucide-react-native';
import { useTheme } from '@/providers/theme-provider';
import { useTranslation } from 'react-i18next';

import { platformActivityTypes } from '@organizer/schemas';
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle, palette, Text } from '@organizer/ui';
import { ActivityCard } from '@/components/activity-card';
import { ListControls, matchesListSearch, type SortDirection } from '@/components/list-controls';
import { DirectoryList } from '@/components/directory-list';
import { LoadingScreen } from '@/components/loading-screen';
import { MainScreen } from '@/components/main-screen';
import { useFeed, type ActivitySection, type FeedFilter, type FeedItem } from '@/lib/activities';
import { errorMessageKey } from '@/lib/errors';
import { useMemberships, useMyOrg } from '@/lib/org';

function sectionOf(item: Pick<FeedItem, 'startsAt'>, now: Date): ActivitySection {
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
  const { scheme } = useTheme();
  const iconColor = palette[scheme].mutedForeground;
  const [filters, setFilters] = useState<FeedFilter[]>([]);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortDirection>('asc');
  const org = useMyOrg();
  const memberships = useMemberships();
  const active = memberships.data?.filter(({ status }) => status === 'active') ?? [];
  const organizationFilters = active.map(({ id, name }) => ({ value: `org:${id}` as const, label: name }));
  const selectedFilters = filters.filter((filter) => !filter.startsWith('org:') ||
    organizationFilters.some(({ value }) => value === filter));
  const feed = useFeed(org.data?.id, { search, filters: selectedFilters, sort, organizationIds: active.map(({ id }) => id) });
  const studio = useMyStudioActivitySessions(!!org.data?.id);
  const studioNow = useActivityClock(studio.data?.flatMap(({ starts_at, ends_at }) => [starts_at, ends_at]));

  if (org.isLoading) return <LoadingScreen />;

  const now = new Date(Math.max(feed.now, studioNow));
  const training = (studio.data ?? []).flatMap((session) => {
    const startsAt = session.starts_at;
    const section = sectionOf({ startsAt }, now);
    const title = t('home:studioTraining', { orgName: session.organization_name });
    const matches = selectedFilters.length === 0 || selectedFilters.includes(section) ||
      selectedFilters.includes(`org:${session.organization_id}`);
    if (!matches || Date.parse(session.ends_at) <= now.getTime() || !matchesListSearch(title, search)) return [];
    return [{ id: `studio:${session.id}`, title, startsAt, studioSession: session }];
  });
  const sections = new Map<ActivitySection | 'created' | 'joined', (FeedItem | (typeof training)[number])[]>();
  for (const item of [...(feed.data ?? []), ...training]) {
    const key = 'studioSession' in item ? sectionOf(item, now)
      : item.isHost ? 'created'
      : item.myStatus === 'going' ? 'joined'
      : sectionOf(item, now);
    const items = sections.get(key);
    if (items) items.push(item);
    else sections.set(key, [item]);
  }
  for (const items of sections.values()) {
    items.sort((a, b) => {
      if (!a.startsAt || !b.startsAt) return Number(!a.startsAt) - Number(!b.startsAt);
      const difference = Date.parse(a.startsAt) - Date.parse(b.startsAt);
      return sort === 'asc' ? difference : -difference;
    });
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
      toolbar={<ListControls<FeedFilter | 'all'> search={search} onSearch={setSearch} multiple
        filter={selectedFilters.length ? selectedFilters : ['all']}
        onFilter={(next) => setFilters(selectedFilters.length && next.includes('all') ? [] : next.filter((value) => value !== 'all'))} sort={sort} onSort={setSort} filters={[
        { value: 'all', label: t('common:listControls.all') },
        { value: 'created', label: t('common:listControls.createdByMe') },
        ...sectionOrder.map((value) => ({ value, label: t(sectionTitle[value]) })),
        ...organizationFilters,
      ]} />}
      floatingAction={canCreate ? { href: '/(app)/activities/new', label: t('common:actions.addActivity') } : undefined}
    >
      <DirectoryList
        stickySectionHeaders
        key={JSON.stringify([org.data?.id, selectedFilters, sort, search])}
        sections={categories.flatMap(({ key, title, data }) => data?.length ? [{ key, title, data }] : [])}
        renderItem={(item) => 'studioSession' in item ? (
          <Card className="flex-row items-center gap-3">
            <SubjectThumbnail kind="organization" name={item.studioSession.organization_name} coverPath={item.studioSession.logo_path} />
            <View className="min-w-0 flex-1 gap-1">
              <Text wrapLongWords className="font-semibold">{item.title}</Text>
              <View className="flex-row flex-wrap items-center gap-x-4 gap-y-1">
                <View className="flex-row items-center gap-1.5">
                  <CalendarDays size={16} color={iconColor} aria-hidden />
                  <Text variant="muted">{formatDate(item.startsAt)}</Text>
                </View>
                <View className="flex-row items-center gap-1.5">
                  <Clock size={16} color={iconColor} aria-hidden />
                  <Text variant="muted">{formatTime(item.startsAt)}</Text>
                </View>
              </View>
            </View>
          </Card>
        ) : <ActivityCard item={item} now={feed.now} />}
        refreshing={feed.isRefetching || studio.isRefetching}
        onRefresh={canCreate ? () => { void feed.refetch(); void studio.refetch(); } : undefined}
        onLoadMore={loadMore}
        loadingMore={feed.isFetchingNextPage}
        loadMoreFailed={feed.isFetchNextPageError}
        hasFloatingAction={canCreate}
        empty={feed.isLoading || studio.isLoading ? <LoadingScreen /> : feed.error || studio.error ? (
          <Card>
            <Text role="alert">{t(errorMessageKey(feed.error ?? studio.error))}</Text>
            <Button variant="outline" onPress={() => { void feed.refetch(); void studio.refetch(); }}>
              <Text>{t('common:actions.retry')}</Text>
            </Button>
          </Card>
        ) : search || selectedFilters.length > 0 ? (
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
