import { Pressable } from 'react-native';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { headerAvatarSize, UserAvatar } from '@/components/user-avatar';
import { useMyProfile } from '@/lib/profile';
import { useAuth } from '@/providers/auth-provider';
import { useIsOnline } from '@/providers/presence-provider';

export function ProfileLink() {
  const { t } = useTranslation('common');
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const online = useIsOnline(userId);
  const profile = useMyProfile(undefined);

  return (
    <Link href="/(app)/profile" asChild>
      <Pressable
        aria-label={`${t('nav.profile')} · ${t(online ? 'presence.online' : 'presence.offline')}`}
        className="rounded-full active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring"
      >
        <UserAvatar userId={userId} path={profile.data?.profile?.avatar_path ?? null} name={profile.data?.profile?.display_name || session?.user.email} size={headerAvatarSize} presenceSize={10} />
      </Pressable>
    </Link>
  );
}
