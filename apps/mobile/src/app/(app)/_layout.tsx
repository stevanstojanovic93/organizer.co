import { useState } from 'react';
import { View } from 'react-native';
import { Redirect, Stack, usePathname } from 'expo-router';

import { ChatNotificationBanner } from '@/components/chat-notification-banner';
import { LoadingScreen } from '@/components/loading-screen';
import { Onboarding } from '@/components/onboarding';
import { useMemberships } from '@/lib/org';
import { useNotificationsRealtime, type Notification } from '@/lib/notifications';
import { useAuth } from '@/providers/auth-provider';

export default function AppLayout() {
  const { session, loading } = useAuth();
  const pathname = usePathname();
  const [notice, setNotice] = useState<Notification | null>(null);
  useNotificationsRealtime(setNotice);
  if (loading) return <LoadingScreen />;
  // Not signed in: sign in first, then come back to this page.
  if (!session) return <Redirect href={pathname && pathname !== '/' ? { pathname: '/(auth)/sign-in', params: { next: pathname } } : '/(auth)/sign-in'} />;
  return (
    <View className="flex-1">
      <SignedIn pathname={pathname} />
      {notice?.user_id === session.user.id ? (
        <ChatNotificationBanner key={notice.id} notification={notice} pathname={pathname} />
      ) : null}
    </View>
  );
}

function SignedIn({ pathname }: { pathname: string }) {
  const memberships = useMemberships();
  if (memberships.isLoading) return <LoadingScreen />;
  const hasActiveOrg = memberships.data?.some((m) => m.status === 'active');
  if (!hasActiveOrg && pathname === '/') return <Redirect href="/(app)/tribes" />;
  const isStandaloneRoute =
    pathname === '/tribes' ||
    (pathname.startsWith('/tribes/') && pathname !== '/tribes/new') ||
    pathname.startsWith('/chat/tribe/') ||
    ['/invite', '/settings', '/profile', '/notifications', '/chats'].some((route) => pathname === route || pathname.startsWith(`${route}/`));
  if (!hasActiveOrg && !isStandaloneRoute) {
    return <Onboarding memberships={memberships.data ?? []} />;
  }
  return <Stack screenOptions={{ headerShown: false }} />;
}
