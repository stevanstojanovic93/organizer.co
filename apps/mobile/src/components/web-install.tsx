import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { Platform } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Card, CardContent, Text } from '@organizer/ui';
import { prepareWebPush } from '@/lib/web-push';

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

interface InstallOptions {
  prompt: InstallPromptEvent | null;
  showAppleInstructions: boolean;
  dismissPrompt: () => void;
}

const WebInstallContext = createContext<InstallOptions | null>(null);

export function WebInstallProvider({ children }: PropsWithChildren) {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [showAppleInstructions, setShowAppleInstructions] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.isSecureContext) return;

    const standalone = window.matchMedia('(display-mode: standalone)');
    const appleDevice = /iPad|iPhone|iPod/.test(navigator.userAgent)
      || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const isStandalone = () => standalone.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const updateDisplayMode = () => {
      setShowAppleInstructions(appleDevice && !isStandalone());
      if (isStandalone()) setPrompt(null);
    };
    const onPrompt = (event: Event) => {
      event.preventDefault();
      if (!isStandalone()) setPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setPrompt(null);
      setShowAppleInstructions(false);
    };

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    standalone.addEventListener('change', updateDisplayMode);
    updateDisplayMode();

    if ('serviceWorker' in navigator) {
      void prepareWebPush().catch((error: unknown) => console.warn('Web service worker registration failed', error));
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      standalone.removeEventListener('change', updateDisplayMode);
    };
  }, []);

  return (
    <WebInstallContext.Provider value={{ prompt, showAppleInstructions, dismissPrompt: () => setPrompt(null) }}>
      {children}
    </WebInstallContext.Provider>
  );
}

export function WebInstallSettings() {
  const { t } = useTranslation(['settings']);
  const install = useContext(WebInstallContext);
  if (!install || (!install.prompt && !install.showAppleInstructions)) return null;

  return (
    <Card>
      <CardContent className="gap-3">
        {install.prompt ? (
          <Button variant="outline" onPress={() => {
            const prompt = install.prompt;
            if (!prompt) return;
            install.dismissPrompt();
            void prompt.prompt().catch((error: unknown) => console.warn('Web installation prompt failed', error));
          }}>
            <Text>{t('settings:webInstall.title')}</Text>
          </Button>
        ) : (
          <>
            <Text variant="label">{t('settings:webInstall.title')}</Text>
            <Text variant="muted">{t('settings:webInstall.iosInstructions')}</Text>
          </>
        )}
      </CardContent>
    </Card>
  );
}
