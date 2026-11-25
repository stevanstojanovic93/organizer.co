import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Card, CardContent, Text, cn } from '@organizer/ui';
import { env } from '@/lib/env';
import { disableWebPush, enableWebPush, isWebPushEnabled, prepareWebPush, supportsWebPush } from '@/lib/web-push';
import { useNativePush } from '@/lib/native-push';
import { preferences } from '@/lib/preferences';

function useWebPush(userId: string) {
  const available = !!env.webPushPublicKey && supportsWebPush();
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const [enabled, setEnabled] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  const [permission, setPermission] = useState<NotificationPermission>();

  useEffect(() => {
    if (!available) return;
    const accountId = userId;
    let active = true;
    async function refresh(clearIssue: boolean) {
      try {
        const worker = await prepareWebPush();
        const subscribed = await isWebPushEnabled(accountId, worker);
        if (!active) return;
        setPermission(Notification.permission);
        setRegistration(worker);
        setEnabled(subscribed);
        if (clearIssue) setError(false);
      } catch {
        if (active) setError(true);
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

  async function toggle() {
    if (pending) return false;
    setPending(true);
    setError(false);
    try {
      if (enabled) {
        await disableWebPush(registration);
        setEnabled(false);
      } else {
        const subscribed = await enableWebPush(userId, registration);
        setEnabled(subscribed);
        setPermission(Notification.permission);
      }
      return true;
    } catch {
      setError(true);
      return false;
    } finally {
      setPending(false);
    }
  }

  return { available, enabled, pending, error, canOffer: permission === 'default', blocked: permission === 'denied', toggle };
}

type PushControls = ReturnType<typeof useNativePush> & {
  isNative: boolean;
  offerDismissed: boolean;
  dismissOffer: () => void;
};

const PushContext = createContext<PushControls | null>(null);

export function PushProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const native = useNativePush(userId);
  const web = useWebPush(userId);
  const key = `organizer.push-offer.${userId}`;
  const [offerDismissed, setOfferDismissed] = useState(() => preferences.get(key) === '1');

  function dismissOffer() {
    setOfferDismissed(true);
    preferences.set(key, '1');
  }

  return (
    <PushContext.Provider value={{ ...(native.available ? native : web), isNative: native.available, offerDismissed, dismissOffer }}>
      {children}
    </PushContext.Provider>
  );
}

export function PushChatOffer() {
  const { t } = useTranslation('settings');
  const push = useContext(PushContext);
  if (!push?.available || !push.canOffer || push.offerDismissed || push.enabled) return null;

  const { dismissOffer, error, pending, toggle } = push;
  async function enable() {
    if (await toggle()) dismissOffer();
  }

  return (
    <View className="w-full max-w-2xl shrink-0 self-center px-5">
      <Card>
        <CardContent className="gap-3">
          <Text>{t('push.offer')}</Text>
          {error ? <Text role="alert" variant="muted">{t('push.error')}</Text> : null}
          <View className="flex-row flex-wrap items-center gap-2">
            <Button size="sm" loading={pending} onPress={() => void enable()}>
              <Text>{t('push.enable')}</Text>
            </Button>
            <Button size="sm" variant="ghost" disabled={pending} onPress={dismissOffer}>
              <Text>{t('push.notNow')}</Text>
            </Button>
          </View>
        </CardContent>
      </Card>
    </View>
  );
}

export function PushSettings() {
  const { t } = useTranslation('settings');
  const push = useContext(PushContext);
  if (!push?.available) return null;
  const { isNative, enabled, pending, toggle, blocked, error } = push;
  const label = t(enabled ? 'push.disable' : 'push.enable');
  const issue = blocked ? t(isNative ? 'push.blocked' : 'webPush.blocked') : error ? t('push.error') : undefined;
  const disabled = pending || blocked;

  return (
    <Card>
      <CardContent className="gap-3">
        {!isNative ? <Text variant="muted">{t('webPush.hint')}</Text> : null}
        {issue ? <Text role="alert" variant="muted">{issue}</Text> : null}
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={label}
          accessibilityState={{ checked: enabled, disabled, busy: pending }}
          className="min-h-touch flex-row items-center justify-between gap-3 disabled:opacity-50"
          disabled={disabled}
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
        {blocked && isNative ? (
          <Button variant="outline" loading={pending} onPress={() => void toggle()}>
            <Text>{t('push.openSystemSettings')}</Text>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
