// Delivers push notifications for new rows in public.notifications.
//
// Triggered by a Database Webhook (INSERT on public.notifications) that calls this
// function with the header `x-webhook-secret: <NOTIFICATION_WEBHOOK_SECRET>`.
// Text is rendered from the recipient's locale using the shared i18n catalogue
// (supabase/functions/_shared/i18n, synced from packages/i18n by `pnpm i18n:sync`).

import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import * as Sentry from 'npm:@sentry/deno@9.46.0';
import { deliverWebPush, webPushPath } from './web-push.ts';
import { fitPush, renderPush, type PushContext, type PushText } from './content.ts';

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

async function pushContext(record: NotificationRow): Promise<PushContext | null> {
  const payload = record.payload;
  if (record.type === 'organization_group_created') {
    if (typeof payload.tribe_id !== 'string' || !record.organization_id) return null;
    const [group, membership] = await Promise.all([
      supabase.from('tribes').select('id').eq('id', payload.tribe_id)
        .eq('organization_id', record.organization_id).eq('is_listed', true).eq('status', 'active').maybeSingle(),
      supabase.from('organization_members').select('user_id').eq('organization_id', record.organization_id)
        .eq('user_id', record.user_id).eq('status', 'active').maybeSingle(),
    ]);
    if (group.error || membership.error) throw new Error('Could not read group announcement context');
    return group.data && membership.data ? {} : null;
  }
  if (record.type === 'organization_activity_published') {
    if (typeof payload.activity_id !== 'string' || !record.organization_id) return null;
    const [activity, membership] = await Promise.all([
      supabase.from('activities').select('title').eq('id', payload.activity_id)
        .eq('organization_id', record.organization_id).eq('visibility', 'organization')
        .is('tribe_id', null).is('deleted_at', null).in('status', ['published', 'confirmed', 'full'])
        .or(`ends_at.is.null,ends_at.gt.${new Date().toISOString()}`).maybeSingle(),
      supabase.from('organization_members').select('user_id').eq('organization_id', record.organization_id)
        .eq('user_id', record.user_id).eq('status', 'active').maybeSingle(),
    ]);
    if (activity.error || membership.error) throw new Error('Could not read organization announcement context');
    return activity.data && membership.data ? { subject: activity.data.title } : null;
  }
  if (record.type === 'activity_start_reminder') {
    if (typeof payload.activity_id !== 'string' || typeof payload.starts_at !== 'string') return null;
    const { data, error } = await supabase.from('activities').select('id')
      .eq('id', payload.activity_id)
      .eq('starts_at', payload.starts_at)
      .gt('starts_at', new Date().toISOString())
      .is('deleted_at', null)
      .in('status', ['published', 'confirmed', 'full'])
      .maybeSingle();
    if (error) throw new Error('Could not read activity reminder context');
    return data ? {} : null;
  }
  if (record.type === 'chat_message') {
    if (typeof payload.message_id !== 'string' || typeof payload.conversation_id !== 'string') return null;
    const [membership, message] = await Promise.all([
      supabase.from('conversation_members').select('user_id')
        .eq('conversation_id', payload.conversation_id).eq('user_id', record.user_id).maybeSingle(),
      supabase.from('messages').select('author_id, body, attachment_name')
        .eq('id', payload.message_id).eq('conversation_id', payload.conversation_id)
        .is('deleted_at', null).maybeSingle(),
    ]);
    if (membership.error || message.error) throw new Error('Could not read chat push context');
    if (!membership.data || !message.data) return null;

    const { data: author } = await supabase.from('profiles').select('display_name')
      .eq('id', message.data.author_id).maybeSingle();
    return {
      chat: {
        sender: author?.display_name,
        body: message.data.body,
        attachment: message.data.attachment_name ?? undefined,
      },
    };
  }

  if (record.type === 'tribe_activity_published' && typeof payload.activity_title === 'string') {
    const { data: group } = typeof payload.tribe_id === 'string'
      ? await supabase.from('tribes').select('name').eq('id', payload.tribe_id).maybeSingle()
      : { data: null };
    return { subject: payload.activity_title, group: group?.name };
  }
  if (typeof payload.subject_name === 'string') return {};
  if (typeof payload.activity_id === 'string') {
    const { data } = await supabase.from('activities').select('title').eq('id', payload.activity_id).maybeSingle();
    return { subject: data?.title };
  }
  if (typeof payload.tribe_id === 'string') {
    const { data } = await supabase.from('tribes').select('name').eq('id', payload.tribe_id).maybeSingle();
    return { subject: data?.name };
  }
  if (typeof payload.type_id === 'string') {
    const { data } = await supabase.from('activity_types').select('key, ui_schema').eq('id', payload.type_id).maybeSingle();
    return { subject: typeof data?.ui_schema?.name === 'string' ? data.ui_schema.name : data?.key };
  }
  return {};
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

    const [{ data: profile }, { data: prefs, error: prefsError }, { data: tokens, error: tokensError }] = await Promise.all([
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

    if (prefsError) throw new Error('Could not read push preferences');
    if (prefs?.enabled === false) return Response.json({ skipped: 'disabled' });
    const context = await pushContext(record);
    if (!context) {
      return Response.json({
        skipped: record.type === 'chat_message' ? 'message_unavailable'
          : record.type === 'organization_group_created' ? 'group_unavailable'
          : 'activity_unavailable',
      });
    }
    const text = renderPush(profile?.locale ?? 'en', record.type, record.payload, context);
    if (!text) return Response.json({ skipped: 'no_template' });

    const publicKey = Deno.env.get('WEB_PUSH_PUBLIC_KEY');
    const privateKey = Deno.env.get('WEB_PUSH_PRIVATE_KEY');
    const subject = Deno.env.get('WEB_PUSH_SUBJECT');
    const vapid = publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;

    const [expo, browser] = await Promise.allSettled([
      tokensError ? Promise.reject(new Error('Could not read native push tokens')) : sendExpo(tokens ?? [], text, record),
      vapid ? sendWeb(record, text, vapid) : Promise.resolve({ sent: 0, removed: 0, failed: 0 }),
    ]);

    for (const outcome of [expo, browser]) {
      if (outcome.status === 'rejected') Sentry.captureException(outcome.reason);
    }
    if (expo.status === 'fulfilled' && expo.value.failed) {
      Sentry.captureMessage('Expo rejected one or more push tickets', 'warning');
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


async function sendExpo(tokens: { token: string }[], text: PushText, record: NotificationRow) {
  const content = fitPush(text, 4000, (fitted) => ({
    ...fitted,
    sound: 'default',
    data: { ...record.payload, notificationId: record.id, type: record.type },
  }));
  const messages = tokens.map(({ token }) => ({ to: token, ...content }));
  if (!messages.length) return { accepted: 0, removed: 0, failed: 0 };

  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(Deno.env.get('EXPO_ACCESS_TOKEN') ? { Authorization: `Bearer ${Deno.env.get('EXPO_ACCESS_TOKEN')}` } : {}),
    },
    body: JSON.stringify(messages),
  });
  if (!res.ok) throw new Error(`Expo push returned HTTP ${res.status}`);

  const result = await res.json() as { data?: { status: string; details?: { error?: string } }[] };
  const tickets = result.data;
  if (!Array.isArray(tickets) || tickets.length !== messages.length) {
    throw new Error('Expo returned an unexpected set of push tickets');
  }

  const stale = tickets.flatMap((ticket, index) =>
    ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered' ? [messages[index]!.to] : [],
  );
  if (stale.length) {
    const { error } = await supabase.from('push_tokens').delete().eq('user_id', record.user_id).in('token', stale);
    if (error) throw new Error('Could not remove expired Expo push tokens');
  }
  const accepted = tickets.filter((ticket) => ticket.status === 'ok').length;
  return { accepted, removed: stale.length, failed: tickets.length - accepted - stale.length };
}

async function sendWeb(
  record: NotificationRow,
  text: PushText,
  vapid: { publicKey: string; privateKey: string; subject: string },
) {
  const { data, error } = await supabase.from('web_push_subscriptions')
    .select('endpoint, p256dh, auth').eq('user_id', record.user_id);
  if (error) throw new Error('Could not read web push subscriptions');
  const path = webPushPath(record.type, record.payload);
  const message = JSON.stringify(fitPush(text, 3993, (fitted) => ({ id: record.id, ...fitted, path })));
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
