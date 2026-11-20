import { Redirect, Stack, useGlobalSearchParams } from 'expo-router';

import { safeNext } from '@/lib/next-path';
import { useAuth } from '@/providers/auth-provider';

export default function AuthLayout() {
  const { session } = useAuth();
  const { next } = useGlobalSearchParams<{ next?: string }>();
  // After signing in, go back to the page that asked for it (e.g. an invitation link).
  if (session) return <Redirect href={safeNext(next) as never} />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
