import { useState } from 'react';
import { Image, View } from 'react-native';
import { Building2, CalendarDays, Users } from 'lucide-react-native';

import { cn, palette } from '@organizer/ui';
import { useCoverUrl } from '@/lib/cover-images';
import { useTheme } from '@/providers/theme-provider';

export function SubjectThumbnail({ kind, coverPath, className }: {
  kind: 'tribe' | 'activity' | 'organization';
  coverPath?: string | null;
  className?: string;
}) {
  const { scheme } = useTheme();
  const { data: uri } = useCoverUrl(coverPath ?? null);
  const [failedUri, setFailedUri] = useState<string>();
  const Icon = kind === 'tribe' ? Users : kind === 'organization' ? Building2 : CalendarDays;

  return (
    <View className={cn('h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-feature', className)}>
      {uri && uri !== failedUri ? (
        <Image source={{ uri }} className="h-full w-full" resizeMode="cover" onError={() => setFailedUri(uri)} />
      ) : (
        <Icon size={20} color={palette[scheme].featureForeground} strokeWidth={1.8} />
      )}
    </View>
  );
}
