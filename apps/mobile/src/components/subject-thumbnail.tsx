import { useState } from 'react';
import { Image, View } from 'react-native';
import { CalendarDays, Users } from 'lucide-react-native';

import { palette } from '@organizer/ui';
import { useCoverUrl } from '@/lib/cover-images';
import { useTheme } from '@/providers/theme-provider';

export function SubjectThumbnail({ kind, coverPath }: {
  kind: 'tribe' | 'activity';
  coverPath?: string | null;
}) {
  const { scheme } = useTheme();
  const { data: uri } = useCoverUrl(coverPath ?? null);
  const [failedUri, setFailedUri] = useState<string>();
  const Icon = kind === 'tribe' ? Users : CalendarDays;

  return (
    <View className="h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
      {uri && uri !== failedUri ? (
        <Image source={{ uri }} className="h-full w-full" resizeMode="cover" onError={() => setFailedUri(uri)} />
      ) : (
        <Icon size={19} color={palette[scheme].foreground} />
      )}
    </View>
  );
}
