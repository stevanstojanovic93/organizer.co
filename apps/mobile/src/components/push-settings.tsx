import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Card, CardContent, Text, cn } from '@organizer/ui';
import { env } from '@/lib/env';
import { disableWebPush, enableWebPush, isWebPushEnabled, prepareWebPush, supportsWebPush } from '@/lib/web-push';
import { useNativePush } from '@/lib/native-push';

function useWebPush(userId: string) {
  const available = !!env.webPushPublicKey && supportsWebPush();
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const [enabled, setEnabled] = useState(false);
  const [pending, setPending] = useState(false);
  const [issue, setIssue] = useState<'blocked' | 'error'>();

  const [prompt, setPrompt] = useState<'offer' | 'guidance'>();
  useEffect(() => {
    if (!available) return;
    const frame = requestAnimationFrame(() => {
      if (Notification.permission === 'default') setPrompt('offer');
      if (Notification.permission === 'denied') setPrompt('guidance');
    });
    return () => cancelAnimationFrame(frame);
  }, [available]);

  useEffect(() => {
    if (!available) return;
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

  async function toggle(fromStartup = false) {
    if (pending) return;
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
        if (fromStartup) setPrompt(subscribed ? undefined : 'guidance');
      }
    } catch {
      setIssue('error');
      if (fromStartup) setPrompt('guidance');
    } finally {
      setPending(false);
    }
  }

  return { available, enabled, pending, issue, prompt, setPrompt, toggle };
}

const PushContext = createContext<{
  native: ReturnType<typeof useNativePush>;
  web: ReturnType<typeof useWebPush>;
} | null>(null);

export function PushProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const { t } = useTranslation(['settings', 'common']);
  const native = useNativePush(userId);
  const web = useWebPush(userId);
  const [dismissed, setDismissed] = useState(false);
  const offer = web.prompt === 'offer';
  const visible = !dismissed && (!!web.prompt || native.deniedAtStartup);
  const dismiss = () => {
    if (web.pending) return;
    if (offer) web.setPrompt('guidance');
    else setDismissed(true);
  };

  return (
    <PushContext.Provider value={{ native, web }}>
      {children}
      {visible ? (
        <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
          <View className="flex-1 items-center justify-center bg-black/50 px-4" accessibilityViewIsModal>
            <Card className="w-full max-w-md">
              <CardContent className="gap-4">
                <Text variant="label">{t('settings:notifications')}</Text>
                <Text>{t(offer ? 'settings:push.offer' : 'settings:push.guidance')}</Text>
                {offer ? (
                  <Button loading={web.pending} onPress={() => void web.toggle(true)}>
                    <Text>{t('settings:push.enable')}</Text>
                  </Button>
                ) : null}
                <Button variant="outline" disabled={web.pending} onPress={dismiss}>
                  <Text>{t(offer ? 'settings:push.notNow' : 'common:actions.done')}</Text>
                </Button>
              </CardContent>
            </Card>
          </View>
        </Modal>
      ) : null}
    </PushContext.Provider>
  );
}

export function PushSettings() {
  const { t } = useTranslation('settings');
  const push = useContext(PushContext);
  if (!push || (!push.native.available && !push.web.available)) return null;
  const { native, web } = push;
  const { enabled, pending, toggle } = native.available ? native : web;
  const label = t(enabled ? 'push.disable' : 'push.enable');
  const issue = native.available
    ? (native.error ? t('push.error') : undefined)
    : (web.issue ? t(`webPush.${web.issue}`) : undefined);

  return (
    <Card>
      <CardContent className="gap-3">
        {web.available ? <Text variant="muted">{t('webPush.hint')}</Text> : null}
        {issue ? <Text role="alert" variant="muted">{issue}</Text> : null}
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={label}
          accessibilityState={{ checked: enabled, disabled: pending, busy: pending }}
          className="min-h-touch flex-row items-center justify-between gap-3 disabled:opacity-50"
          disabled={pending}
          onPress={() => void toggle()}
        >
          <Text className="flex-shrink">{label}</Text>
          <View
            aria-hidden
            className={cn('h-6 w-10 shrink-0 justify-center rounded-full border px-0.5',
              enabled ? 'items-end border-primary bg-primary' : 'items-start border-muted-foreground bg-muted')}
          >
            <View className={cn('h-4 w-4 rounded-full', enabled ? 'bg-primary-foreground' : 'bg-muted-foreground')} />
          </View>
        </Pressable>
      </CardContent>
    </Card>
  );
}
