import { useState, type ReactNode } from 'react';
import { Image, View } from 'react-native';
import { UserRound } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { cn, palette } from '@organizer/ui';
import { useAvatarUrl } from '@/lib/profile';
import { useIsOnline } from '@/providers/presence-provider';
import { useTheme } from '@/providers/theme-provider';

export function UserAvatar({ userId, path, size, label, fallback, presenceSize = 5 }: {
  userId: string;
  path: string | null;
  size: number;
  presenceSize?: number;
  label?: string;
  fallback?: ReactNode;
}) {
  const { t } = useTranslation('common');
  const { scheme } = useTheme();
  const online = useIsOnline(userId);
  const { data: url } = useAvatarUrl(path);
  const [failedUrl, setFailedUrl] = useState<string>();

  const dotInset = Math.round(size * (0.5 - Math.SQRT1_2 / 2) - presenceSize / 2);

  return (
    <View className="relative shrink-0" style={{ width: size, height: size }}>
      <View className="h-full w-full items-center justify-center overflow-hidden rounded-full border border-border bg-muted">
        {url && url !== failedUrl ? (
          <Image source={{ uri: url }} className="h-full w-full" resizeMode="cover"
            accessibilityLabel={label} onError={() => setFailedUrl(url)} />
        ) : fallback ?? <UserRound size={Math.round(size * 0.48)} color={palette[scheme].foreground} />}
      </View>
      <View
        accessible
        accessibilityLabel={t(online ? 'presence.online' : 'presence.offline')}
        style={{ bottom: dotInset, right: dotInset, width: presenceSize, height: presenceSize }}
        className={cn('absolute rounded-full',
          online ? 'bg-green-700 dark:bg-green-400' : 'bg-zinc-500 dark:bg-zinc-400')}
      />
    </View>
  );
}
