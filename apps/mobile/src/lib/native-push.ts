import { useEffect } from 'react';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { AppState, Platform } from 'react-native';

import { env } from './env';
import { secureStorage } from './secure-storage';
import { Sentry } from './sentry';
import { supabase } from './supabase';

const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : undefined;
const supported = !!platform && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
const storageKey = (userId: string) =>
  `organizer.push.${new URL(env.supabaseUrl).host.replace(/[^\w.-]/g, '_')}.${userId}`;

let writeQueue = Promise.resolve();
let registrationVersion = 0;
let authChanges = 0;

function queueWrite(write: () => Promise<void>) {
  const pending = writeQueue.then(write);
  writeQueue = pending.catch(() => {});
  return pending;
}

async function removeToken(userId: string, token: string) {
  const { error } = await supabase.from('push_tokens').delete().eq('user_id', userId).eq('token', token);
  if (error) throw new Error('Could not remove native push token');
}

export async function withNativePushDisabled<T>(changeAccount: () => Promise<T>): Promise<T> {
  if (!supported) return changeAccount();

  registrationVersion++;
  authChanges++;
  try {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) throw new Error('Could not read session for native push cleanup');
    if (session) {
      const userId = session.user.id;
      await queueWrite(async () => {
        const token = await secureStorage.getItem(storageKey(userId));
        if (!token) return;
        await removeToken(userId, token);
        await secureStorage.removeItem(storageKey(userId));
      });
    }
    return await changeAccount();
  } finally {
    authChanges--;
  }
}

export function useNativePush(userId: string | undefined) {
  useEffect(() => {
    if (!supported || !platform || !userId) return;
    const devicePlatform = platform;
    const accountId = userId;
    let active = true;
    let pending = false;

    async function register() {
      if (pending || authChanges) return;
      pending = true;
      const version = registrationVersion;
      try {
        const notifications = await import('expo-notifications');
        if (!active || version !== registrationVersion) return;
        notifications.setNotificationHandler({
          handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: true,
            shouldSetBadge: false,
          }),
        });
        if (devicePlatform === 'android') {
          await notifications.setNotificationChannelAsync('default', {
            name: 'Default',
            importance: notifications.AndroidImportance.DEFAULT,
          });
        }
        const current = await notifications.getPermissionsAsync();
        if (!active || version !== registrationVersion) return;
        const permission = current.granted || !current.canAskAgain ||
          current.ios?.status === notifications.IosAuthorizationStatus.PROVISIONAL
          ? current
          : await notifications.requestPermissionsAsync();
        const permitted = permission.granted ||
          permission.ios?.status === notifications.IosAuthorizationStatus.PROVISIONAL;
        const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
        if (permitted && !projectId) throw new Error('Missing EAS project ID for native push');

        const token = permitted ? (await notifications.getExpoPushTokenAsync({ projectId })).data : null;
        await queueWrite(async () => {
          if (!active || version !== registrationVersion) return;
          const key = storageKey(accountId);
          const previous = await secureStorage.getItem(key);
          if (previous && previous !== token) {
            await removeToken(accountId, previous);
            await secureStorage.removeItem(key);
          }
          if (!token) return;
          // Keep the token locally before writing so a subsequent sign-out can revoke it.
          if (previous !== token) await secureStorage.setItem(key, token);
          const { error } = await supabase.from('push_tokens').upsert({
            user_id: accountId,
            token,
            platform: devicePlatform,
            last_seen_at: new Date().toISOString(),
          }, { onConflict: 'token' });
          if (error) throw new Error('Could not register native push token');
        });
      } catch (error) {
        if (__DEV__) console.warn('Native push registration failed', error);
        Sentry.captureException(error);
      } finally {
        pending = false;
      }
    }

    void register();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void register();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [userId]);
}
