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
    let active = true;
    void (async () => {
      try {
        const worker = await prepareWebPush();
        const subscribed = await isWebPushEnabled(userId, worker);
        if (!active) return;
        setRegistration(worker);
        setEnabled(subscribed);
        if (Notification.permission === 'denied') setIssue('blocked');
      } catch {
        if (active) setIssue('error');
      }
    })();
    return () => { active = false; };
  }, [available, userId]);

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
