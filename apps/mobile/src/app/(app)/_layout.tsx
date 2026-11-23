import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Redirect, router, Stack, usePathname } from 'expo-router';

import { ChatNotificationBanner } from '@/components/chat-notification-banner';
import { LoadingScreen } from '@/components/loading-screen';
import { Onboarding } from '@/components/onboarding';
import { useMemberships } from '@/lib/org';
import { useNotificationsRealtime, type Notification } from '@/lib/notifications';
import { QueryProvider } from '@/providers/query-provider';
import { useAuth } from '@/providers/auth-provider';

export default function AppLayout() {
  const { session, loading } = useAuth();
  const pathname = usePathname();
  const userId = session?.user.id;
  const [account, setAccount] = useState({ userId, switched: false });
  if (userId !== account.userId) {
    setAccount({ userId, switched: !!userId && !!account.userId });
  }

  if (loading) return <LoadingScreen />;
  if (!session) return <Redirect href={pathname && pathname !== '/' ? { pathname: '/(auth)/sign-in', params: { next: pathname } } : '/(auth)/sign-in'} />;
  return (
    <QueryProvider key={session.user.id}>
      <AccountStack pathname={pathname} userId={session.user.id} switched={account.switched} />
    </QueryProvider>
  );
}

function AccountStack({ pathname, userId, switched }: { pathname: string; userId: string; switched: boolean }) {
  const [notice, setNotice] = useState<Notification | null>(null);
  useNotificationsRealtime(setNotice);
  return (
    <View className="flex-1">
      <SignedIn pathname={pathname} switched={switched} />
      {notice?.user_id === userId ? (
        <ChatNotificationBanner key={notice.id} notification={notice} pathname={pathname} />
      ) : null}
    </View>
  );
}

function SignedIn({ pathname, switched }: { pathname: string; switched: boolean }) {
  const memberships = useMemberships();
  const [restoringProfile, setRestoringProfile] = useState(switched);

  useEffect(() => {
    if (!restoringProfile || memberships.isLoading) return;
    // The keyed navigator has mounted for the new user. Return to the profile
    // without restoring screens from the previous user's navigation history.
    const frame = requestAnimationFrame(() => {
      router.replace('/(app)/profile');
      setRestoringProfile(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [restoringProfile, memberships.isLoading]);

  if (memberships.isLoading) return <LoadingScreen />;
  const hasActiveOrg = memberships.data?.some((m) => m.status === 'active');
  if (!restoringProfile && !hasActiveOrg && pathname === '/') return <Redirect href="/(app)/tribes" />;
  const isStandaloneRoute =
    pathname === '/tribes' ||
    (pathname.startsWith('/tribes/') && pathname !== '/tribes/new') ||
    pathname.startsWith('/chat/tribe/') ||
    ['/invite', '/settings', '/profile', '/notifications', '/chats'].some((route) => pathname === route || pathname.startsWith(`${route}/`));
  if (!restoringProfile && !hasActiveOrg && !isStandaloneRoute) {
    return <Onboarding memberships={memberships.data ?? []} />;
  }
  return <Stack screenOptions={{ headerShown: false }} />;
}
