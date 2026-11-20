// Delivers push notifications for new rows in public.notifications.
//
// Triggered by a Database Webhook (INSERT on public.notifications) that calls this
// function with the header `x-webhook-secret: <NOTIFICATION_WEBHOOK_SECRET>`.
// Text is rendered from the recipient's locale using the shared i18n catalogue
// (supabase/functions/_shared/i18n, synced from packages/i18n by `pnpm i18n:sync`).

import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import * as Sentry from 'npm:@sentry/deno@9.46.0';
import en from '../_shared/i18n/en/notifications.json' with { type: 'json' };
import srLatn from '../_shared/i18n/sr-Latn/notifications.json' with { type: 'json' };

type Catalog = Record<string, { title: string; body: string }>;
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
  const fill = (s: string) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => String(payload[k] ?? ''));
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
    if (!tokens?.length) return Response.json({ skipped: 'no_tokens' });

    const text = render(profile?.locale ?? 'en', record.type, record.payload);
    if (!text) return Response.json({ skipped: 'no_template' });

    const messages = tokens.map(({ token }) => ({
      to: token,
      title: text.title,
      body: text.body,
      sound: 'default',
      data: { notificationId: record.id, type: record.type, ...record.payload },
    }));

    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(Deno.env.get('EXPO_ACCESS_TOKEN') ? { Authorization: `Bearer ${Deno.env.get('EXPO_ACCESS_TOKEN')}` } : {}),
      },
      body: JSON.stringify(messages),
    });

    // Remove tokens Expo reports as no longer registered.
    const result = await res.json();
    const stale = (result.data ?? [])
      .map((r: { status: string; details?: { error?: string } }, i: number) =>
        r.status === 'error' && r.details?.error === 'DeviceNotRegistered' ? messages[i]!.to : null,
      )
      .filter(Boolean);
    if (stale.length) await supabase.from('push_tokens').delete().in('token', stale);

    return Response.json({ sent: messages.length, removed: stale.length });
  } catch (error) {
    Sentry.captureException(error);
    return new Response('error', { status: 500 });
  }
});
