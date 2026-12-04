import { ActivityScheduleIndicator } from '@/components/activity-schedule-indicator';
import { ActivityMetadata } from '@/components/activity-metadata';
import { CoverImage } from '@/components/cover-image';
import { Pressable, View } from 'react-native';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Lock, Users } from 'lucide-react-native';

import { Badge, Card, CardHeader, palette, Text } from '@organizer/ui';
import type { FeedItem } from '@/lib/activities';
import { formatActivityTitle, formatDate, formatTime } from '@/lib/format';
import { useTheme } from '@/providers/theme-provider';

export function ActivityCard({ item, now }: { item: FeedItem; now: number }) {
  const { t } = useTranslation(['activities', 'activityTypes', 'common']);
  const { scheme } = useTheme();
  const title = formatActivityTitle(item.title, item.startsAt);
  const spotsLeft = item.maxParticipants === null ? null : Math.max(0, item.maxParticipants - item.going);
  const where = item.location.name || t(`activities:create.locationKind.${item.location.kind}`, { defaultValue: '' });

  return (
    <Link href={{ pathname: '/(app)/activities/[id]', params: { id: item.id } }} asChild>
      <Pressable role="link" aria-label={title} className="rounded-lg active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring">
        <Card>
          <CoverImage cover={item.coverPath} className="aspect-[2.4] rounded-2xl" />
          <CardHeader divided className="flex-row items-center gap-2">
            <ActivityScheduleIndicator startsAt={item.startsAt} status={item.status} now={now} />
            <Text variant="h3" className="min-w-0 flex-1 tracking-tight">{title}</Text>
            <ChevronRight size={18} color={palette[scheme].mutedForeground} />
          </CardHeader>
          {item.groupName && (
            <Text variant="muted" className="text-xs" wrapLongWords>
              {[item.groupName, item.isHost && t('common:listControls.createdByMe')].filter(Boolean).join(' | ')}
            </Text>
          )}
          <View className="flex-row flex-wrap items-center gap-2">
            {item.typeKey !== 'freeform' ? (
              <Badge variant="outline" className="max-w-full px-3 py-1">
                <Text wrapLongWords className="min-w-0 shrink text-sm">{item.typeName ?? t(`activityTypes:${item.typeKey}.name`, { defaultValue: item.typeKey })}</Text>
              </Badge>
            ) : null}
            <Badge variant={item.status === 'confirmed' ? 'default' : 'secondary'} className="px-3 py-1">
              <Text className="text-sm">{t(item.status === 'confirmed' && item.typeKey === 'lunch_out' ? 'activities:status.lunchConfirmed' : `activities:status.${item.status}`)}</Text>
            </Badge>
            {item.visibility === 'invite' ? (
              <View className="flex-row items-center gap-1">
                <Lock size={14} color={palette[scheme].mutedForeground} />
                <Text variant="muted">{t('activities:feed.private')}</Text>
              </View>
            ) : null}
          </View>
          <ActivityMetadata
            when={item.startsAt ? formatDate(item.startsAt) : t('activities:feed.noDate')}
            time={item.startsAt ? formatTime(item.startsAt) : undefined}
            where={where}
          />
          <View className="flex-row flex-wrap items-center gap-2 border-t border-border pt-4">
            <View className="flex-row items-center gap-2">
              <Users size={16} color={palette[scheme].mutedForeground} />
              <Text variant="small">{t('common:participants', { count: item.going })}</Text>
            </View>
            {spotsLeft !== null ? <Text variant="muted">· {t('common:spotsLeft', { count: spotsLeft })}</Text> : null}
            {item.isHost ? (
              <Badge variant="secondary" className="px-3 py-1">
                <Text className="text-sm">{t('activities:feed.host')}</Text>
              </Badge>
            ) : item.myStatus && item.myStatus !== 'left' && item.myStatus !== 'declined' ? (
              <Badge variant="secondary" className="px-3 py-1">
                <Text className="text-sm">{t(item.myStatus === 'going' ? 'activities:feed.imGoing' : `activities:participation.${item.myStatus}`)}</Text>
              </Badge>
            ) : null}
          </View>
        </Card>
      </Pressable>
    </Link>
  );
}
