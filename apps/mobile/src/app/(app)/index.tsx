import { View } from 'react-native';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react-native';

import { platformActivityTypes } from '@organizer/schemas';
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle, palette, Text } from '@organizer/ui';
import { ActivityCard } from '@/components/activity-card';
import { LoadingScreen } from '@/components/loading-screen';
import { MainScreen } from '@/components/main-screen';
import { useFeed, type FeedItem } from '@/lib/activities';
import { errorMessageKey } from '@/lib/errors';
import { useMyOrg } from '@/lib/org';
import { useTheme } from '@/providers/theme-provider';

type SectionKey = 'happeningNow' | 'today' | 'thisWeek' | 'later' | 'noDate';

function sectionOf(item: FeedItem, now: Date): SectionKey {
  if (!item.startsAt) return 'noDate';
  const start = new Date(item.startsAt);
  const end = item.endsAt ? new Date(item.endsAt) : new Date(start.getTime() + 3 * 3600_000);
  if (start <= now && end >= now) return 'happeningNow';
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);
  if (start <= endOfToday) return 'today';
  if (start.getTime() - now.getTime() <= 7 * 24 * 3600_000) return 'thisWeek';
  return 'later';
}

const sectionTitle: Record<SectionKey, string> = {
  happeningNow: 'home:happeningNow',
  today: 'home:today',
  thisWeek: 'home:thisWeek',
  later: 'activities:feed.later',
  noDate: 'activities:feed.noDate',
};

export default function Home() {
  const { t } = useTranslation(['home', 'activities', 'activityTypes', 'settings', 'common', 'errors']);
  const { scheme } = useTheme();
  const org = useMyOrg();
  const feed = useFeed(org.data?.id);

  if (org.isLoading || (feed.isLoading && !!org.data)) return <LoadingScreen />;

  const now = new Date();
  const sections = new Map<SectionKey, FeedItem[]>();
  for (const item of feed.data ?? []) {
    const key = sectionOf(item, now);
    sections.set(key, [...(sections.get(key) ?? []), item]);
  }
  const order: SectionKey[] = ['happeningNow', 'today', 'thisWeek', 'later', 'noDate'];

  return (
    <MainScreen
      title={t('home:title')}
      refreshing={feed.isRefetching}
      onRefresh={() => void feed.refetch()}
      compactAction={org.data ? (
        <Link href="/(app)/activities/new" asChild>
          <Button size="icon" className="rounded-full" aria-label={t('home:createActivity')}>
            <Plus color={palette[scheme].primaryForeground} size={22} />
          </Button>
        </Link>
      ) : undefined}
    >
          {feed.error ? (
            <Card>
              <Text role="alert">{t(errorMessageKey(feed.error))}</Text>
              <Button variant="outline" onPress={() => void feed.refetch()}>
                <Text>{t('common:actions.retry')}</Text>
              </Button>
            </Card>
          ) : null}

          {(feed.data?.length ?? 0) === 0 && !feed.error ? (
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
          ) : null}

          {order.map((key) => {
            const items = sections.get(key);
            if (!items?.length) return null;
            return (
              <View key={key} className="gap-3">
                <Text variant="h3" className="text-lg tracking-tight">{t(sectionTitle[key])}</Text>
                {items.map((item) => (
                  <ActivityCard key={item.id} item={item} />
                ))}
              </View>
            );
          })}
    </MainScreen>
  );
}
