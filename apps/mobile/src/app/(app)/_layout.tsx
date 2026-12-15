import { useEffect, useState } from 'react';
import { Redirect, router, Stack, usePathname } from 'expo-router';

import { LoadingScreen } from '@/components/loading-screen';
import { Onboarding } from '@/components/onboarding';
import { PushProvider } from '@/components/push-settings';
import { useStudio } from "@/lib/studio";
import { buildingOrgId } from '@/lib/building';
import { useMyOrg, useMemberships } from '@/lib/org';
import { useNotificationsRealtime } from '@/lib/notifications';
import { useSuperowner } from '@/lib/platform';
import { PresenceProvider } from '@/providers/presence-provider';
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
      <PresenceProvider userId={session.user.id}>
        <PushProvider userId={session.user.id}>
          <SignedIn pathname={pathname} switched={account.switched} />
        </PushProvider>
      </PresenceProvider>
    </QueryProvider>
  );
}

function SignedIn({ pathname, switched }: { pathname: string; switched: boolean }) {
  useNotificationsRealtime();
  const memberships = useMemberships();
  const current = useMyOrg();
  const building = current.data?.id === buildingOrgId;
  const studio = useStudio(!building && current.data?.role === 'owner' ? current.data.id : undefined);
  const studioRoute = pathname === '/' || /^\/(activities|tribes)(\/|$)/.test(pathname);
  const hasActiveOrg = memberships.data?.some((m) => m.status === 'active');
  const activityDetail = /^\/activities\/[0-9a-f-]{36}$/i.test(pathname);
  const superowner = useSuperowner(!hasActiveOrg && activityDetail);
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

  if (memberships.isLoading || (!hasActiveOrg && activityDetail && superowner.isLoading)) return <LoadingScreen />;
  if (!restoringProfile && !hasActiveOrg && pathname === '/') return <Redirect href="/(app)/tribes" />;
  if (!restoringProfile && !building && pathname.startsWith('/building/')) return <Redirect href="/" />;
  if (!restoringProfile && building) {
    if (pathname === '/organizations') {
      return <Redirect href={{ pathname: '/organizations/[id]', params: { id: buildingOrgId } }} />;
    }
    if (studioRoute || /^\/(chat\/tribe|activity-types|studio)(\/|$)/.test(pathname)) {
      return <Redirect href={pathname.startsWith('/tribes') ? '/building/issues' : '/building/report'} />;
    }
  }
  if (studioRoute && studio.isLoading) return <LoadingScreen />;
  if (!restoringProfile && studioRoute && studio.data?.manager) return <Redirect href="/studio" />;
  const isStandaloneRoute =
    (activityDetail && superowner.data === true) ||
    pathname === '/tribes' ||
    (pathname.startsWith('/tribes/') && pathname !== '/tribes/new') ||
    pathname.startsWith('/chat/tribe/') || pathname.startsWith('/organizations') ||
    ['/invite', '/settings', '/profile', '/notifications', '/chats', '/platform', '/admin', '/moderation'].some((route) => pathname === route || pathname.startsWith(`${route}/`));
  if (!restoringProfile && !hasActiveOrg && !isStandaloneRoute) {
    return <Onboarding memberships={memberships.data ?? []} />;
  }
  return <Stack screenOptions={{ headerShown: false }} />;
}
