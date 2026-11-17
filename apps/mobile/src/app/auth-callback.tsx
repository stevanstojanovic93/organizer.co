import { useEffect } from 'react';
import { router, useLocalSearchParams } from 'expo-router';

import { LoadingScreen } from '@/components/loading-screen';
import { supabase } from '@/lib/supabase';

// Deep link target of the magic link (PKCE flow): exchanges the one-time code for a session.
export default function AuthCallback() {
  const { code } = useLocalSearchParams<{ code?: string }>();

  useEffect(() => {
    if (!code) {
      router.replace('/(auth)/sign-in');
      return;
    }
    void supabase.auth.exchangeCodeForSession(code).finally(() => router.replace('/'));
  }, [code]);

  return <LoadingScreen />;
}
