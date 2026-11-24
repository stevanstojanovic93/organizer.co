import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, Card, CardContent, Text } from '@organizer/ui';
import { env } from '@/lib/env';
import { disableWebPush, enableWebPush, isWebPushEnabled, prepareWebPush, supportsWebPush } from '@/lib/web-push';
import { useAuth } from '@/providers/auth-provider';

export function WebPushSettings() {
  const { t } = useTranslation('settings');
  const { session } = useAuth();
  const userId = session?.user.id;
  const available = !!env.webPushPublicKey && supportsWebPush();
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const [enabled, setEnabled] = useState(false);
  const [pending, setPending] = useState(false);
  const [issue, setIssue] = useState<'blocked' | 'error'>();

  useEffect(() => {
    if (!available || !userId) return;
    const accountId = userId;
    let active = true;
    async function refresh(clearIssue: boolean) {
      try {
        const worker = await prepareWebPush();
        const subscribed = await isWebPushEnabled(accountId, worker);
        if (!active) return;
        setRegistration(worker);
        setEnabled(subscribed);
        if (Notification.permission === 'denied') setIssue('blocked');
        else if (clearIssue) setIssue(undefined);
      } catch {
        if (active) setIssue('error');
      }
    }
    function onFocus() {
      if (!pending) void refresh(true);
    }
    if (!pending) void refresh(false);
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
    };
  }, [available, pending, userId]);

  if (!available || !userId) return null;

  async function toggle() {
    if (!registration || !userId) return;
    setPending(true);
    setIssue(undefined);
    try {
      if (enabled) {
        await disableWebPush(registration);
        setEnabled(false);
      } else {
        const subscribed = await enableWebPush(userId, registration);
        setEnabled(subscribed);
        if (!subscribed && Notification.permission === 'denied') setIssue('blocked');
      }
    } catch {
      setIssue('error');
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardContent className="gap-3">
        <Text variant="label">{t('webPush.title')}</Text>
        <Text variant="muted">{t('webPush.hint')}</Text>
        {issue ? <Text role="alert" variant="muted">{t(issue === 'blocked' ? 'webPush.blocked' : 'webPush.error')}</Text> : null}
        <Button variant="outline" disabled={!registration || issue === 'blocked'} loading={pending} onPress={() => void toggle()}>
          <Text>{t(enabled ? 'webPush.disable' : 'webPush.enable')}</Text>
        </Button>
      </CardContent>
    </Card>
  );
}
