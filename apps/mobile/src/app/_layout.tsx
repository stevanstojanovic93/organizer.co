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
import { trackWebKeyboardViewport } from '@/lib/web-keyboard-viewport';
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
    return trackWebKeyboardViewport();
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
