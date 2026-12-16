import { useState, type ReactNode } from 'react';
import { Image, View } from 'react-native';
import { UserRound } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { cn, palette, Text } from '@organizer/ui';
import { useAvatarUrl } from '@/lib/profile';
import { useIsOnline } from '@/providers/presence-provider';
import { useTheme } from '@/providers/theme-provider';

export const headerAvatarSize = 44;

export function avatarInitials(name?: string) {
  return name?.trim().split(/\s+/).slice(0, 2)
    .map((part) => Array.from(part)[0] ?? '').join('').toLocaleUpperCase();
}

export function UserAvatar({
  userId, path, size, label, name, fallback, frameClassName, presenceSize = 5, cornerRadius = size / 2,
}: {
  userId: string;
  path: string | null;
  size: number;
  presenceSize?: number;
  cornerRadius?: number;
  label?: string;
  name?: string;
  fallback?: ReactNode;
  frameClassName?: string;
}) {
  const { t } = useTranslation('common');
  const { scheme } = useTheme();
  const online = useIsOnline(userId);
  const { data: url } = useAvatarUrl(path);
  const [failedUrl, setFailedUrl] = useState<string>();

  const initials = avatarInitials(name);
  const dotInset = Math.round(cornerRadius * (1 - Math.SQRT1_2) - presenceSize / 2);

  return (
    <View className="relative shrink-0" style={{ width: size, height: size }}>
      <View
        className={cn('h-full w-full items-center justify-center overflow-hidden border border-border bg-muted dark:border-input', frameClassName)}
        style={{ borderRadius: cornerRadius }}
      >
        {url && url !== failedUrl ? (
          <Image source={{ uri: url }} className="h-full w-full" resizeMode="cover"
            accessibilityLabel={label} onError={() => setFailedUrl(url)} />
        ) : fallback ?? (initials
          ? <Text className="font-semibold" style={{ fontSize: Math.round(size * 0.34) }}>{initials}</Text>
          : <UserRound size={Math.round(size * 0.48)} color={palette[scheme].foreground} />
        )}
      </View>
      {presenceSize > 0 ? (
        <View
          accessible
          accessibilityLabel={t(online ? 'presence.online' : 'presence.offline')}
          style={{ bottom: dotInset, right: dotInset, width: presenceSize, height: presenceSize }}
          className={cn('absolute rounded-full',
            online ? 'bg-green-700 dark:bg-green-400' : 'bg-zinc-500 dark:bg-zinc-400')}
        />
      ) : null}
    </View>
  );
}
