import { ActivityScheduleIndicator } from '@/components/activity-schedule-indicator';
import { CoverImage } from '@/components/cover-image';
import { Pressable, View } from 'react-native';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Lock } from 'lucide-react-native';

import { Badge, Card, palette, Text } from '@organizer/ui';
import type { FeedItem } from '@/lib/activities';
import { formatDateTime } from '@/lib/format';
import { useTheme } from '@/providers/theme-provider';

export function ActivityCard({ item, now }: { item: FeedItem; now: number }) {
  const { t } = useTranslation(['activities', 'activityTypes', 'common']);
  const { scheme } = useTheme();
  const spotsLeft = item.maxParticipants === null ? null : Math.max(0, item.maxParticipants - item.going);
  const where = item.location.name || t(`activities:create.locationKind.${item.location.kind}`, { defaultValue: '' });

  return (
    <Link href={{ pathname: '/(app)/activities/[id]', params: { id: item.id } }} asChild>
      <Pressable role="link" aria-label={item.title} className="rounded-lg active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring">
        <Card className="gap-3">
          <CoverImage cover={item.coverPath} />
          <View className="flex-row flex-wrap items-center gap-2">
            {item.typeKey !== 'freeform' ? (
              <Badge variant="outline">
                <Text wrapLongWords>{item.typeName ?? t(`activityTypes:${item.typeKey}.name`, { defaultValue: item.typeKey })}</Text>
              </Badge>
            ) : null}
            <Badge variant={item.status === 'confirmed' ? 'default' : 'secondary'}>
              <Text>{t(item.status === 'confirmed' && item.typeKey === 'lunch_out' ? 'activities:status.lunchConfirmed' : `activities:status.${item.status}`)}</Text>
            </Badge>
            {item.visibility === 'invite' ? (
              <View className="flex-row items-center gap-1">
                <Lock size={14} color={palette[scheme].mutedForeground} />
                <Text variant="muted">{t('activities:feed.private')}</Text>
              </View>
            ) : null}
          </View>
          <View className="flex-row items-center gap-2">
            <ActivityScheduleIndicator startsAt={item.startsAt} status={item.status} now={now} />
            <Text variant="h3" className="min-w-0 flex-1">{item.title}</Text>
          </View>
          <Text variant="muted">
            {[item.startsAt ? formatDateTime(item.startsAt) : t('activities:feed.noDate'), where].filter(Boolean).join(' · ')}
          </Text>
          <View className="flex-row flex-wrap items-center gap-2 border-t border-border pt-3">
            <Text variant="small">{t('common:participants', { count: item.going })}</Text>
            {spotsLeft !== null ? <Text variant="muted">· {t('common:spotsLeft', { count: spotsLeft })}</Text> : null}
            {item.isHost ? (
              <Badge variant="secondary">
                <Text>{t('activities:feed.host')}</Text>
              </Badge>
            ) : item.myStatus && item.myStatus !== 'left' && item.myStatus !== 'declined' ? (
              <Badge variant="secondary">
                <Text>{t(`activities:participation.${item.myStatus}`)}</Text>
              </Badge>
            ) : null}
          </View>
        </Card>
      </Pressable>
    </Link>
  );
}
