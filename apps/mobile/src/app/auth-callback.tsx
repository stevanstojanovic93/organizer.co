import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';

import { LoadingScreen } from '@/components/loading-screen';
import { finishGoogleAccount } from '@/lib/accounts';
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
// - PKCE (?code=...): OAuth and magic links requested in the app; the code is exchanged for a session.
// - Fragment tokens (#access_token=...): links sent by the server, e.g. invitation emails.
// Then continues to ?next=... (an in-app path) or the home screen.
export default function AuthCallback() {
  const { code, next, oauth, addAccount } = useLocalSearchParams<{ code?: string; next?: string; oauth?: string; addAccount?: string }>();
  const inviteStarted = useRef(false);
  const addingStarted = useRef(false);
  const url = Linking.useLinkingURL();
  const invitationUrl = oauth === '1' ? null : url;

  useEffect(() => {
    const go = () => router.replace(safeNext(next) as never);
    if (oauth === '1' && addAccount === '1') {
      if (addingStarted.current) return;
      addingStarted.current = true;
      const failed = () => router.replace({ pathname: '/profile', params: { oauthError: '1' } });
      if (code) void finishGoogleAccount(code).then(() => router.replace('/profile'), failed);
      else failed();
      return;
    }
    if (oauth === '1') {
      const finish = async () => {
        if (typeof code === 'string' && code) {
          // The web client exchanges the PKCE code during initialization.
          const { data } = Platform.OS === 'web'
            ? await supabase.auth.getSession()
            : await supabase.auth.exchangeCodeForSession(code);
          if (data.session) {
            go();
            return;
          }
        }
        router.replace({
          pathname: '/(auth)/sign-in',
          params: { next: safeNext(next), oauthError: '1' },
        });
      };
      void finish();
      return;
    }
    const tokens = fragmentTokens(invitationUrl);
    if (tokens) {
      if (inviteStarted.current) return;
      inviteStarted.current = true;
      void supabase.auth.setSession(tokens).then(async ({ data, error }) => {
        const invitation = /^\/invite\/([0-9a-f]{64})$/.exec(safeNext(next));
        if (!error && data.session && invitation) {
          const result = await supabase.rpc('accept_invitation', { p_token: invitation[1]! });
          if (!result.error) {
            router.replace('/');
            return;
          }
        }
        go();
      });
      return;
    }
    if (code) {
      // On web supabase-js may already have exchanged the code (detectSessionInUrl); either way
      // continue once a session exists.
      void supabase.auth.exchangeCodeForSession(code).finally(go);
      return;
    }
    void supabase.auth.getSession().then(({ data }) => (data.session ? go() : router.replace('/(auth)/sign-in')));
  }, [code, next, oauth, addAccount, invitationUrl]);

  return <LoadingScreen />;
}
