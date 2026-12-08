import webPush from 'npm:web-push@3.6.7';

interface WebPushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

const providers = new Set([
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
  'web.push.apple.com',
]);

// Subscription endpoints are supplied by clients. Only send to known push providers.
export function isPushEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint);
    const knownHost = providers.has(url.hostname) || url.hostname.endsWith('.notify.windows.com');
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && knownHost;
  } catch {
    return false;
  }
}

export function webPushPath(type: string, payload: Record<string, unknown>) {
  if (type === 'organization_invitation' && typeof payload.invite_token === 'string' && /^[0-9a-f]{64}$/.test(payload.invite_token)) {
    return `/invite/${payload.invite_token}`;
  }
  const uuid = (value: unknown): value is string =>
    typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
  if (type === 'chat_message' && uuid(payload.subject_id) && (payload.kind === 'activity' || payload.kind === 'tribe' || payload.kind === 'organization' || payload.kind === 'studio_direct')) {
    return `/chat/${payload.kind}/${payload.subject_id}`;
  }
  if ((type === 'activity_reported' || type === 'tribe_reported' || type === 'organization_reported') && uuid(payload.organization_id)) {
    return `/moderation?organizationId=${payload.organization_id}`;
  }
  if (type === 'studio_training_booked') return '/';
  if (type === 'studio_repeat_schedule' && uuid(payload.studio_org) && uuid(payload.repeat_package)) {
    return `/studio?org=${payload.studio_org}&repeatPackage=${payload.repeat_package}`;
  }
  if (uuid(payload.studio_org)) return `/studio?org=${payload.studio_org}`;
  if (uuid(payload.activity_id)) return `/activities/${payload.activity_id}`;
  if (uuid(payload.tribe_id)) return `/tribes/${payload.tribe_id}`;
  if (uuid(payload.organization_id)) return `/organizations/${payload.organization_id}`;
  return '/notifications';
}

export async function deliverWebPush(
  subscription: WebPushSubscription,
  message: string,
  vapidDetails: { subject: string; publicKey: string; privateKey: string },
): Promise<'sent' | 'expired' | 'failed'> {
  if (!isPushEndpoint(subscription.endpoint)) return 'failed';

  try {
    const request = webPush.generateRequestDetails({
      endpoint: subscription.endpoint,
      keys: { p256dh: subscription.p256dh, auth: subscription.auth },
    }, message, { vapidDetails, TTL: 3600 });

    const headers = new Headers();
    for (const [name, value] of Object.entries(request.headers)) {
      if (name.toLowerCase() !== 'content-length') headers.set(name, String(value));
    }

    const response = await fetch(request.endpoint, {
      method: request.method,
      headers,
      body: Uint8Array.from(request.body),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    await response.body?.cancel();
    if (response.status === 404 || response.status === 410) return 'expired';
    return response.ok ? 'sent' : 'failed';
  } catch {
    // Network failures are retryable. Avoid logging subscription URLs or keys.
    return 'failed';
  }
}
