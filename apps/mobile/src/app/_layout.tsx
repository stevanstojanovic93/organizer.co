import '../global.css';
import '@/lib/i18n';
import { Sentry } from '@/lib/sentry';

import { useLayoutEffect } from 'react';
import { Platform } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AnimatedSplash } from '@/components/brand/animated-splash';
import { WebInstallProvider } from '@/components/web-install';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { ThemeProvider, useTheme } from '@/providers/theme-provider';

function ThemedStack() {
  const { scheme } = useTheme();
  const { loading } = useAuth();
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <AnimatedSplash isAppReady={!loading}>
        <Stack screenOptions={{ headerShown: false }} />
      </AnimatedSplash>
    </>
  );
}

function RootLayout() {
  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const viewport = window.visualViewport;
    const root = document.getElementById('root');
    if (!viewport || !root) return;

    const resetFrame = () => {
      root.style.removeProperty('--app-viewport-top');
      root.style.removeProperty('--app-viewport-height');
    };
    const syncFrame = () => {
      // Keep pinch zoom under browser control.
      if (viewport.scale !== 1) {
        resetFrame();
        return;
      }

      // The root is positioned in document coordinates. Keyboard focus can
      // move both the document and the visual viewport within that document.
      root.style.setProperty('--app-viewport-top', `${Math.max(0, viewport.pageTop)}px`);
      root.style.setProperty('--app-viewport-height', `${viewport.height}px`);
    };

    syncFrame();
    viewport.addEventListener('resize', syncFrame);
    viewport.addEventListener('scroll', syncFrame);
    window.addEventListener('scroll', syncFrame);
    return () => {
      viewport.removeEventListener('resize', syncFrame);
      viewport.removeEventListener('scroll', syncFrame);
      window.removeEventListener('scroll', syncFrame);
      resetFrame();
    };
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <ThemeProvider>
            <WebInstallProvider>
              <ThemedStack />
            </WebInstallProvider>
          </ThemeProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default Sentry.wrap(RootLayout);
