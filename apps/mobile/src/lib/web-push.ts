import { Platform } from 'react-native';

import { env } from '@/lib/env';
import { preferences } from '@/lib/preferences';
import { supabase } from '@/lib/supabase';

const workerPath = '/push-sw.js';
const preferenceKey = (userId: string) => `organizer.web-push.${env.supabaseUrl}.${userId}`;
let pendingPushChange: Promise<unknown> = Promise.resolve();

function queuePushChange<T>(run: () => Promise<T>) {
  const next = pendingPushChange.then(run);
  pendingPushChange = next.catch(() => {});
  return next;
}

async function activeUserId() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session?.user.id;
}

export function supportsWebPush() {
  return Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;
}

async function pushRegistration() {
  return navigator.serviceWorker.getRegistration(workerPath);
}

export async function prepareWebPush() {
  const registration = await navigator.serviceWorker.register(workerPath);
  if (registration.active) return registration;
  return navigator.serviceWorker.ready;
}

async function isWebPushEnabled(userId: string, registration: ServiceWorkerRegistration) {
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription || Notification.permission !== 'granted') return false;

  const { data, error } = await supabase.from('web_push_subscriptions')
    .select('endpoint').eq('user_id', userId).eq('endpoint', subscription.endpoint).maybeSingle();
  if (error) throw error;
  return !!data;
}

async function enableWebPush(userId: string, registration: ServiceWorkerRegistration) {
  if (!env.webPushPublicKey) throw new Error('Web push is not configured');
  if (Notification.permission !== 'granted') return false;

  // An unregistered subscription can belong to a previous account on this browser.
  if (await isWebPushEnabled(userId, registration)) return true;
  const previous = await registration.pushManager.getSubscription();
  await previous?.unsubscribe();

  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: env.webPushPublicKey,
  });
  const keys = subscription.toJSON().keys;
  try {
    if (!keys?.p256dh || !keys.auth) throw new Error('Missing web push subscription keys');
    const { error } = await supabase.from('web_push_subscriptions').upsert({
      endpoint: subscription.endpoint,
      user_id: userId,
      p256dh: keys.p256dh,
      auth: keys.auth,
    }, { onConflict: 'endpoint' });
    if (error) throw error;
  } catch (error) {
    await subscription.unsubscribe().catch(() => {});
    throw error;
  }
  return true;
}

async function disableWebPush(registration: ServiceWorkerRegistration) {
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return;
  const results = await Promise.allSettled([
    supabase.from('web_push_subscriptions').delete().eq('endpoint', subscription.endpoint).then(({ error }) => {
      if (error) throw error;
    }),
    subscription.unsubscribe(),
  ]);
  if (results.every((result) => result.status === 'rejected')) throw new Error('Could not disable web push');
}

/** Restore a remembered opt-in without prompting for browser permission. */
export function syncWebPush(userId: string) {
  return queuePushChange(async () => {
    if (await activeUserId() !== userId) return false;
    const worker = await prepareWebPush();
    const desired = preferences.get(preferenceKey(userId));
    if (await isWebPushEnabled(userId, worker)) {
      if (desired === '0') {
        await disableWebPush(worker);
        return false;
      }
      if (desired === null) preferences.set(preferenceKey(userId), '1');
      return true;
    }
    return desired === '1' && Notification.permission === 'granted'
      ? enableWebPush(userId, worker)
      : false;
  });
}

export async function setWebPushEnabled(userId: string, enabled: boolean) {
  if (enabled && Notification.permission === 'default' && await Notification.requestPermission() !== 'granted') return false;
  return queuePushChange(async () => {
    if (await activeUserId() !== userId) return false;
    const worker = await prepareWebPush();
    if (!enabled) {
      await disableWebPush(worker);
      preferences.set(preferenceKey(userId), '0');
      return false;
    }
    const subscribed = await enableWebPush(userId, worker);
    if (subscribed) preferences.set(preferenceKey(userId), '1');
    return subscribed;
  });
}

/** Remove the outgoing browser subscription before changing sessions, keeping its preference. */
export function withWebPushSuspended<T>(changeAccount: () => Promise<T>): Promise<T> {
  if (!supportsWebPush()) return changeAccount();

  return queuePushChange(async () => {
    const worker = await pushRegistration().catch(() => undefined);
    if (worker) {
      const userId = await activeUserId().catch(() => undefined);
      if (userId && preferences.get(preferenceKey(userId)) === null
        && await isWebPushEnabled(userId, worker).catch(() => false)) {
        preferences.set(preferenceKey(userId), '1');
      }
      await disableWebPush(worker).catch(() => {});
    }
    return changeAccount();
  });
}
