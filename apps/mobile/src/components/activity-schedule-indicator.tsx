import { View } from 'react-native';
import { Clock } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { palette } from '@organizer/ui';
import type { ActivityStatus } from '@/lib/activities';
import { useTheme } from '@/providers/theme-provider';

export function ActivityScheduleIndicator({ startsAt, status, now }: {
  startsAt: string | null;
  status: ActivityStatus;
  now: number;
}) {
  const { t } = useTranslation('activities');
  const { scheme } = useTheme();

  if (status === 'draft' || status === 'cancelled' || status === 'completed') return null;
  const upcoming = startsAt !== null && Date.parse(startsAt) > now;
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={t(upcoming ? 'schedule.upcoming' : 'schedule.active')}
      className="h-4 w-4 items-center justify-center"
    >
      {upcoming ? <Clock size={16} color={palette[scheme].mutedForeground} /> : (
        <View className="h-2.5 w-2.5 rounded-full bg-green-700 dark:bg-green-400" />
      )}
    </View>
  );
}
