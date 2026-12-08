import { AppState, Platform } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@organizer/schemas';

import { env } from './env';
import { secureStorage } from './secure-storage';

// On iOS/Android the session lives in the Keychain/Keystore. On web, supabase-js uses
// its default browser storage for now; moving web to HttpOnly cookie sessions needs a
// small server (Expo Router API routes) and is planned before the public web launch.
export const supabase = createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
  auth: {
    storage: Platform.OS === 'web' ? undefined : secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web' && new URLSearchParams(globalThis.location?.search).get('addAccount') !== '1' &&
      !new URLSearchParams(globalThis.location?.search).get('next')?.startsWith('/invite/'),
    flowType: 'pkce',
  },
});

// Refresh tokens only while the app is in the foreground.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
