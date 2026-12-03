import { createClient, type Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

import { withNativePushDisabled } from './native-push';
import { env } from './env';
import { secureStorage } from './secure-storage';
import { supabase } from './supabase';
import { withWebPushSuspended } from './web-push';

const key = `organizer.accounts.${new URL(env.supabaseUrl).hostname}`;
const storage = () => Platform.OS === 'web' ? globalThis.localStorage : secureStorage;

interface SavedAccount {
  id: string;
  email: string;
  refreshToken: string;
}

async function readAccounts(): Promise<SavedAccount[]> {
  const value = await storage().getItem(key);
  return value ? JSON.parse(value) as SavedAccount[] : [];
}

export async function savedAccounts() {
  return (await readAccounts()).map(({ id, email }) => ({ id, email }));
}

export async function forgetAccount(id: string) {
  const accounts = (await readAccounts()).filter((account) => account.id !== id);
  await storage().setItem(key, JSON.stringify(accounts));
}

const accountAuth = createClient(env.supabaseUrl, env.supabaseAnonKey, {
  auth: {
    storageKey: `${key}.temporary`,
    flowType: 'pkce',
    // Keep the PKCE verifier across the Google redirect, but never persist a second session here.
    persistSession: true,
    storage: {
      getItem: (name) => name.endsWith('-code-verifier') ? storage().getItem(name) : null,
      setItem: (name, value) => { if (name.endsWith('-code-verifier')) return storage().setItem(name, value); },
      removeItem: (name) => { if (name.endsWith('-code-verifier')) return storage().removeItem(name); },
    },
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
}).auth;

async function activateAccount(getSession: () => Promise<Session>) {
  const current = await supabase.auth.getSession();
  if (current.error) throw current.error;
  const previous = current.data.session;
  if (!previous?.user.email) throw new Error('Missing active account');

  const next = await getSession();
  const latest = await supabase.auth.getSession();
  if (latest.error) throw latest.error;
  if (latest.data.session?.user.id !== previous.user.id) throw new Error('Active account changed');

  // Store the latest rotating tokens before changing the app client.
  const saved = new Map((await readAccounts()).map((account) => [account.id, account]));
  for (const { user, refresh_token } of [latest.data.session, next]) {
    if (user.email) saved.set(user.id, { id: user.id, email: user.email, refreshToken: refresh_token });
  }
  await storage().setItem(key, JSON.stringify([...saved.values()]));

  const setSession = () => supabase.auth.setSession({
    access_token: next.access_token,
    refresh_token: next.refresh_token,
  });
  const { error } = next.user.id === previous.user.id
    ? await setSession()
    : await withWebPushSuspended(() => withNativePushDisabled(setSession));
  if (error) throw error;
}

export function requestGoogleAccount(redirectTo: string) {
  return accountAuth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: Platform.OS !== 'web', queryParams: { prompt: 'select_account' } },
  });
}

export function finishGoogleAccount(code: string) {
  return activateAccount(async () => {
    const { data, error } = await accountAuth.exchangeCodeForSession(code);
    if (error) throw error;
    if (!data.session) throw new Error('Missing Google session');
    return data.session;
  });
}

export function requestAccountCode(email: string) {
  return accountAuth.signInWithOtp({
    email,
    options: { emailRedirectTo: Linking.createURL('auth-callback', { queryParams: { next: '/profile' } }), shouldCreateUser: true },
  });
}

export function addAccount(email: string, token: string) {
  return activateAccount(async () => {
    const { data, error } = await accountAuth.verifyOtp({ email, token, type: 'email' });
    if (error) throw error;
    if (!data.session) throw new Error('Missing verified session');
    return data.session;
  });
}

export function switchAccount(id: string) {
  return activateAccount(async () => {
    const account = (await readAccounts()).find((entry) => entry.id === id);
    if (!account) throw new Error('Missing saved account');
    const { data, error } = await accountAuth.refreshSession({ refresh_token: account.refreshToken });
    if (error) throw error;
    if (!data.session || data.session.user.id !== id) throw new Error('Unexpected account session');
    return data.session;
  });
}

export async function signOut() {
  const { error } = await withWebPushSuspended(() => withNativePushDisabled(() => supabase.auth.signOut()));
  if (error) throw error;
}

export async function deleteCurrentAccount(accountId: string) {
  const { data, error } = await supabase.functions.invoke<{
    deleted: boolean;
    reason?: 'requires_owner' | 'retry';
  }>('delete-account', { body: { accountId } });
  if (error || !data) throw error ?? new Error('Missing account deletion result');
  if (!data.deleted) return data.reason ?? 'retry';

  const signOutDeletedAccount = () => supabase.auth.signOut({ scope: 'local' });
  try {
    await forgetAccount(accountId);
  } finally {
    const { data: current } = await supabase.auth.getSession();
    if (current.session?.user.id === accountId) {
      try {
        await withWebPushSuspended(() => withNativePushDisabled(signOutDeletedAccount));
      } finally {
        // Push cleanup can fail after the server has already removed the account.
        const { data: remaining } = await supabase.auth.getSession();
        if (remaining.session?.user.id === accountId) await signOutDeletedAccount();
      }
    }
  }
  return 'deleted';
}
