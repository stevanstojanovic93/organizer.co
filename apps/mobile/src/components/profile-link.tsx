import { useState } from 'react';
import { Image, Pressable } from 'react-native';
import { Link } from 'expo-router';
import { UserRound } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { palette } from '@organizer/ui';
import { useAvatarUrl, useMyProfile } from '@/lib/profile';
import { useTheme } from '@/providers/theme-provider';

export function ProfileLink() {
  const { t } = useTranslation('common');
  const { scheme } = useTheme();
  const profile = useMyProfile(undefined);
  const { data: url } = useAvatarUrl(profile.data?.profile?.avatar_path ?? null);
  const [failedUrl, setFailedUrl] = useState<string>();

  return (
    <Link href="/(app)/profile" asChild>
      <Pressable
        aria-label={t('nav.profile')}
        className="h-11 w-11 items-center justify-center overflow-hidden rounded-full border border-border bg-muted active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring"
      >
        {url && url !== failedUrl ? (
          <Image source={{ uri: url }} className="h-full w-full" onError={() => setFailedUrl(url)} />
        ) : (
          <UserRound size={20} color={palette[scheme].foreground} />
        )}
      </Pressable>
    </Link>
  );
}
