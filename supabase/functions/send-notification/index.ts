// Delivers push notifications for new rows in public.notifications.
//
// Triggered by a Database Webhook (INSERT on public.notifications) that calls this
// function with the header `x-webhook-secret: <NOTIFICATION_WEBHOOK_SECRET>`.
// Text is rendered from the recipient's locale using the shared i18n catalogue
// (supabase/functions/_shared/i18n, synced from packages/i18n by `pnpm i18n:sync`).

import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import * as Sentry from 'npm:@sentry/deno@9.46.0';
import { deliverWebPush, webPushPath } from './web-push.ts';
import en from '../_shared/i18n/en/notifications.json' with { type: 'json' };
import srLatn from '../_shared/i18n/sr-Latn/notifications.json' with { type: 'json' };

type Catalog = Record<string, { title: string; body: string; namedTitle?: string }>;
const catalogs: Record<string, Catalog> = { en: en as Catalog, 'sr-Latn': srLatn as Catalog };

Sentry.init({
  dsn: Deno.env.get('SENTRY_DSN'),
  environment: Deno.env.get('APP_ENV') ?? 'local',
  tracesSampleRate: 0.1,
});

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

interface NotificationRow {
  id: string;
  user_id: string;
  organization_id: string | null;
  type: string;
  payload: Record<string, unknown>;
}

function render(locale: string, type: string, payload: Record<string, unknown>) {
  const entry = catalogs[locale]?.[type] ?? catalogs.en[type];
  if (!entry) return null;
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (_, k) => String(payload[k] ?? ''));
  if (entry.namedTitle && typeof payload.subject_name === 'string') {
    return {
      title: fill(entry.namedTitle),
      body: typeof payload.actor_name === 'string' ? payload.actor_name : fill(entry.body),
    };
  }
  return { title: fill(entry.title), body: fill(entry.body) };
}

// Constant-time comparison so the secret cannot be guessed byte by byte.
function safeEqual(a: string, b: string) {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i]! ^ y[i]!;
  return diff === 0;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('NOTIFICATION_WEBHOOK_SECRET') ?? '';
  if (req.method !== 'POST' || !secret || !safeEqual(req.headers.get('x-webhook-secret') ?? '', secret)) {
    return new Response('forbidden', { status: 403 });
  }

  try {
    const { record } = (await req.json()) as { record: NotificationRow };

    const [{ data: profile }, { data: prefs }, { data: tokens }] = await Promise.all([
      supabase.from('profiles').select('locale').eq('id', record.user_id).single(),
      supabase
        .from('notification_preferences')
        .select('enabled')
        .eq('user_id', record.user_id)
        .eq('trigger', record.type)
        .eq('channel', 'push')
        .maybeSingle(),
      supabase.from('push_tokens').select('token').eq('user_id', record.user_id),
    ]);

    if (prefs && prefs.enabled === false) return Response.json({ skipped: 'disabled' });
    const text = render(profile?.locale ?? 'en', record.type, record.payload);
    if (!text) return Response.json({ skipped: 'no_template' });

    const publicKey = Deno.env.get('WEB_PUSH_PUBLIC_KEY');
    const privateKey = Deno.env.get('WEB_PUSH_PRIVATE_KEY');
    const subject = Deno.env.get('WEB_PUSH_SUBJECT');
    const vapid = publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;

    const [expo, browser] = await Promise.allSettled([
      sendExpo(tokens ?? [], text, record),
      vapid ? sendWeb(record, text, vapid) : Promise.resolve({ sent: 0, removed: 0, failed: 0 }),
    ]);

    for (const outcome of [expo, browser]) {
      if (outcome.status === 'rejected') Sentry.captureException(outcome.reason);
    }
    if (browser.status === 'fulfilled' && browser.value.failed) {
      Sentry.captureMessage('Web push delivery failed for one or more subscriptions', 'warning');
    }
    return Response.json({
      expo: expo.status === 'fulfilled' ? expo.value : { failed: true },
      web: browser.status === 'fulfilled' ? browser.value : { failed: true },
    }, { status: expo.status === 'rejected' || browser.status === 'rejected' ? 500 : 200 });
  } catch (error) {
    Sentry.captureException(error);
    return new Response('error', { status: 500 });
  }
});


async function sendExpo(tokens: { token: string }[], text: { title: string; body: string }, record: NotificationRow) {
  const messages = tokens.map(({ token }) => ({
    to: token,
    ...text,
    sound: 'default',
    data: { notificationId: record.id, type: record.type, ...record.payload },
  }));
  if (!messages.length) return { sent: 0, removed: 0 };

  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(Deno.env.get('EXPO_ACCESS_TOKEN') ? { Authorization: `Bearer ${Deno.env.get('EXPO_ACCESS_TOKEN')}` } : {}),
    },
    body: JSON.stringify(messages),
  });
  if (!res.ok) throw new Error(`Expo push returned HTTP ${res.status}`);

  const result = await res.json();
  const stale = (result.data ?? [])
    .map((r: { status: string; details?: { error?: string } }, i: number) =>
      r.status === 'error' && r.details?.error === 'DeviceNotRegistered' ? messages[i]?.to : null,
    )
    .filter(Boolean);
  if (stale.length) await supabase.from('push_tokens').delete().in('token', stale);
  return { sent: messages.length, removed: stale.length };
}

async function sendWeb(
  record: NotificationRow,
  text: { title: string; body: string },
  vapid: { publicKey: string; privateKey: string; subject: string },
) {
  const { data, error } = await supabase.from('web_push_subscriptions')
    .select('endpoint, p256dh, auth').eq('user_id', record.user_id);
  if (error) throw new Error('Could not read web push subscriptions');
  const message = JSON.stringify({ id: record.id, ...text, path: webPushPath(record.type, record.payload) });
  const counts = { sent: 0, removed: 0, failed: 0 };
  for (let offset = 0; offset < data.length; offset += 20) {
    await Promise.all(data.slice(offset, offset + 20).map(async (subscription) => {
      const result = await deliverWebPush(subscription, message, vapid);
      if (result === 'expired') {
        const { error: removeError } = await supabase.from('web_push_subscriptions').delete()
          .eq('user_id', record.user_id).eq('endpoint', subscription.endpoint).eq('p256dh', subscription.p256dh);
        counts[removeError ? 'failed' : 'removed']++;
      } else {
        counts[result]++;
      }
    }));
  }
  return counts;
}
