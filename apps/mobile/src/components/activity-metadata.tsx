import { View } from 'react-native';
import { CalendarDays, Clock, MapPin } from 'lucide-react-native';

import { cn, palette, Text } from '@organizer/ui';
import { useTheme } from '@/providers/theme-provider';

export function ActivityMetadata({ when, time, where, className }: { when: string; time?: string; where?: string; className?: string }) {
  const { scheme } = useTheme();
  const color = palette[scheme].mutedForeground;

  return (
    <View className={cn('flex-row flex-wrap gap-x-4 gap-y-2', className)}>
      <View className="max-w-full flex-row items-center gap-2">
        <CalendarDays size={16} color={color} />
        <Text variant="muted" wrapLongWords className="min-w-0 shrink">{when}</Text>
      </View>
      {time ? (
        <View className="flex-row items-center gap-2">
          <Clock size={16} color={color} />
          <Text variant="muted">{time}</Text>
        </View>
      ) : null}
      {where ? (
        <View className="max-w-full flex-row items-center gap-2">
          <MapPin size={16} color={color} />
          <Text variant="muted" wrapLongWords className="min-w-0 shrink">{where}</Text>
        </View>
      ) : null}
    </View>
  );
}
