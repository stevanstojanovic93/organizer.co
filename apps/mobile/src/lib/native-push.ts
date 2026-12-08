import { useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { AppState, Linking, Platform } from 'react-native';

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
  const [enabled, setEnabled] = useState(false);
  const [pending, setPending] = useState(true);
  const [canOffer, setCanOffer] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState(false);
  const update = useRef<(enable: boolean) => Promise<boolean>>(null);

  useEffect(() => {
    if (!supported || !userId) return;
    let active = true;
    let subscription: { remove(): void } | undefined;
    void import('expo-notifications').then((notifications) => {
      if (!active) return;
      const open = (response: ReturnType<typeof notifications.getLastNotificationResponse>) => {
        const data = response?.notification.request.content.data;
        if (data?.type !== 'organization_invitation' || typeof data.invite_token !== 'string' ||
            !/^[0-9a-f]{64}$/.test(data.invite_token)) return;
        router.push({ pathname: '/invite/[token]', params: { token: data.invite_token } });
        notifications.clearLastNotificationResponse();
      };
      subscription = notifications.addNotificationResponseReceivedListener(open);
      open(notifications.getLastNotificationResponse());
    });
    return () => { active = false; subscription?.remove(); };
  }, [userId]);

  useEffect(() => {
    if (!supported || !platform || !userId) return;
    const devicePlatform = platform;
    const accountId = userId;
    let active = true;
    let busy = false;
    const key = storageKey(accountId);
    const disabledKey = `${key}.disabled`;

    async function register(enable?: boolean) {
      if (busy || authChanges) return false;
      busy = true;
      setPending(true);
      setError(false);
      const version = registrationVersion;
      try {
        const notifications = await import('expo-notifications');
        if (!active || version !== registrationVersion) return false;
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
        const optedOut = (await secureStorage.getItem(disabledKey)) === '1';
        const desired = enable ?? !optedOut;
        const current = await notifications.getPermissionsAsync();
        if (!active || version !== registrationVersion) return false;
        const canRequest = enable === true && current.canAskAgain &&
          !current.granted && current.ios?.status !== notifications.IosAuthorizationStatus.PROVISIONAL;
        const permission = canRequest ? await notifications.requestPermissionsAsync() : current;
        if (!active || version !== registrationVersion) return false;
        const permitted = permission.granted ||
          permission.ios?.status === notifications.IosAuthorizationStatus.PROVISIONAL;
        setCanOffer(!optedOut && !permitted && permission.canAskAgain && permission.status === 'undetermined');
        setBlocked(!permitted && !permission.canAskAgain);
        const openSettings = enable === true && !permitted && !current.canAskAgain;
        const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
        if (desired && permitted && !projectId) throw new Error('Missing EAS project ID for native push');

        const token = desired && permitted ? (await notifications.getExpoPushTokenAsync({ projectId })).data : null;
        await queueWrite(async () => {
          if (!active || version !== registrationVersion) return;
          const previous = await secureStorage.getItem(key);
          if (previous && previous !== token) {
            await removeToken(accountId, previous);
            await secureStorage.removeItem(key);
          }
          if (enable === false) await secureStorage.setItem(disabledKey, '1');
          if (enable === true && (permitted || openSettings)) await secureStorage.removeItem(disabledKey);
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
        if (active && version === registrationVersion) {
          setEnabled(!!token);
          if (openSettings) await Linking.openSettings();
          return true;
        }
        return false;
      } catch (error) {
        if (active) setError(true);
        if (__DEV__) console.warn('Native push registration failed', error);
        Sentry.captureException(error);
        return false;
      } finally {
        busy = false;
        if (active) setPending(false);
      }
    }

    update.current = register;
    void register();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void register();
    });
    return () => {
      active = false;
      update.current = null;
      subscription.remove();
    };
  }, [userId]);

  return {
    available: supported,
    enabled,
    pending,
    error,
    canOffer,
    blocked,
    toggle: () => update.current?.(!enabled),
  };
}
