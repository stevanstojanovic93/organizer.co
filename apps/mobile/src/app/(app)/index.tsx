import { RefreshControl, ScrollView, View } from 'react-native';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Plus, Settings } from 'lucide-react-native';

import { platformActivityTypes } from '@organizer/schemas';
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle, palette, Text } from '@organizer/ui';
import { ActivityCard } from '@/components/activity-card';
import { LoadingScreen } from '@/components/loading-screen';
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
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        contentContainerClassName="grow"
        refreshControl={<RefreshControl refreshing={feed.isRefetching} onRefresh={() => void feed.refetch()} />}
      >
        <View className="w-full max-w-2xl self-center gap-6 px-5 py-6">
          <View className="flex-row items-center justify-between">
            <Text variant="h1">{t('home:title')}</Text>
            <Link href="/(app)/settings" asChild>
              <Button variant="ghost" size="icon" aria-label={t('settings:title')}>
                <Settings color={palette[scheme].foreground} size={22} />
              </Button>
            </Link>
          </View>

          {org.data ? (
            <Link href="/(app)/activities/new" asChild>
              <Button>
                <Plus color={palette[scheme].primaryForeground} size={18} />
                <Text>{t('home:createActivity')}</Text>
              </Button>
            </Link>
          ) : null}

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
                <CardDescription>{t('home:emptyBody')}</CardDescription>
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
                <Text variant="h3">{t(sectionTitle[key])}</Text>
                {items.map((item) => (
                  <ActivityCard key={item.id} item={item} />
                ))}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
