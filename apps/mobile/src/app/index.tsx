import { Redirect } from 'expo-router';

import { useAuth } from '@/providers/auth-provider';
import { LoadingScreen } from '@/components/loading-screen';

export default function Index() {
  const { session, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  return <Redirect href={session ? '/(app)' : '/(auth)/sign-in'} />;
}
