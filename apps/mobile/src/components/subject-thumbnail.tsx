import { View } from 'react-native';
import { Building2, CalendarDays, UserRound, Users } from 'lucide-react-native';

import { cn, palette } from '@organizer/ui';
import { CoverImage } from '@/components/cover-image';
import { useTheme } from '@/providers/theme-provider';

export function SubjectThumbnail({ kind, coverPath, className }: {
  kind: 'tribe' | 'activity' | 'organization' | 'studio_direct';
  coverPath?: string | null;
  className?: string;
}) {
  const { scheme } = useTheme();
  const Icon = kind === 'studio_direct' ? UserRound : kind === 'tribe' ? Users : kind === 'organization' ? Building2 : CalendarDays;

  return (
    <View className={cn('h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-feature', className)}>
      <CoverImage
        cover={coverPath ?? null}
        className="h-full w-full aspect-auto rounded-none"
        fallback={<Icon size={20} color={palette[scheme].featureForeground} strokeWidth={1.8} />}
      />
    </View>
  );
}
