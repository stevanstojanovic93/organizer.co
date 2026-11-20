import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';

import { LoadingScreen } from '@/components/loading-screen';
import { safeNext } from '@/lib/next-path';
import { supabase } from '@/lib/supabase';

/** Tokens in the URL fragment: links Supabase sends from the server (invitation emails). */
function fragmentTokens(url: string | null) {
  const fragment = Platform.OS === 'web' ? globalThis.location?.hash ?? '' : (url?.split('#')[1] ?? '');
  const params = new URLSearchParams(fragment.replace(/^#/, ''));
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  return accessToken && refreshToken ? { access_token: accessToken, refresh_token: refreshToken } : null;
}

// Target of every sign-in link. Two kinds:
// - PKCE (?code=...): magic links requested in the app; the code is exchanged for a session.
// - Fragment tokens (#access_token=...): links sent by the server, e.g. invitation emails.
// Then continues to ?next=... (an in-app path) or the home screen.
export default function AuthCallback() {
  const { code, next } = useLocalSearchParams<{ code?: string; next?: string }>();
  const url = Linking.useLinkingURL();

  useEffect(() => {
    const go = () => router.replace(safeNext(next) as never);
    const tokens = fragmentTokens(url);
    if (tokens) {
      void supabase.auth.setSession(tokens).finally(go);
      return;
    }
    if (code) {
      // On web supabase-js may already have exchanged the code (detectSessionInUrl); either way
      // continue once a session exists.
      void supabase.auth.exchangeCodeForSession(code).finally(go);
      return;
    }
    void supabase.auth.getSession().then(({ data }) => (data.session ? go() : router.replace('/(auth)/sign-in')));
  }, [code, next, url]);

  return <LoadingScreen />;
}
