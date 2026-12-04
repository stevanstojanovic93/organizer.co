import { View } from 'react-native';
import { Building2, CalendarDays, UserRound, Users } from 'lucide-react-native';

import { cn, palette, Text } from '@organizer/ui';
import { avatarInitials, UserAvatar } from '@/components/user-avatar';
import { CoverImage } from '@/components/cover-image';
import { useTheme } from '@/providers/theme-provider';

export function SubjectThumbnail({ kind, coverPath, avatarPath, name, className }: {
  kind: 'tribe' | 'activity' | 'organization' | 'studio_direct';
  coverPath?: string | null;
  avatarPath?: string | null;
  name?: string;
  className?: string;
}) {
  const { scheme } = useTheme();
  const Icon = kind === 'studio_direct' ? UserRound : kind === 'tribe' ? Users : kind === 'organization' ? Building2 : CalendarDays;

  const useInitials = kind === 'studio_direct' || kind === 'organization';
  const initials = avatarInitials(name);
  if (kind === 'studio_direct' && !coverPath) {
    return <View className={className}><UserAvatar userId="" path={avatarPath ?? null} name={name} size={44} presenceSize={0} /></View>;
  }

  return (
    <View className={cn('h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-feature', className)}>
      <CoverImage
        cover={coverPath ?? null}
        className="h-full w-full aspect-auto rounded-none"
        fallback={useInitials && initials ? <Text className="font-semibold">{initials}</Text> : <Icon size={20} color={palette[scheme].featureForeground} strokeWidth={1.8} />}
      />
    </View>
  );
}
