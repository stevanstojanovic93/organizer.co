import { Platform } from 'react-native';

import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';

const workerPath = '/push-sw.js';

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

export async function isWebPushEnabled(userId: string, registration: ServiceWorkerRegistration) {
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription || Notification.permission !== 'granted') return false;

  const { data, error } = await supabase.from('web_push_subscriptions')
    .select('endpoint').eq('user_id', userId).eq('endpoint', subscription.endpoint).maybeSingle();
  if (error) throw error;
  return !!data;
}

export async function enableWebPush(userId: string, registration: ServiceWorkerRegistration) {
  if (!env.webPushPublicKey) throw new Error('Web push is not configured');
  if (await Notification.requestPermission() !== 'granted') return false;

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

export async function disableWebPush(registration?: ServiceWorkerRegistration) {
  if (!supportsWebPush()) return;
  const worker = registration ?? await pushRegistration();
  const subscription = await worker?.pushManager.getSubscription();
  if (!subscription) return;
  const results = await Promise.allSettled([
    supabase.from('web_push_subscriptions').delete().eq('endpoint', subscription.endpoint).then(({ error }) => {
      if (error) throw error;
    }),
    subscription.unsubscribe(),
  ]);
  if (results.every((result) => result.status === 'rejected')) throw new Error('Could not disable web push');
}

export async function signOut() {
  // A failure to revoke a browser subscription must not prevent sign-out.
  await disableWebPush().catch(() => {});
  return supabase.auth.signOut();
}
