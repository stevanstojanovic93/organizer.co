import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import * as SplashScreen from 'expo-splash-screen';

import { useTheme } from '@/providers/theme-provider';
import AnimatedLogo, { DARK_COLORS, LIGHT_COLORS } from './animated-logo';

if (Platform.OS !== 'web') {
  void SplashScreen.preventAutoHideAsync().catch(() => {});
}

function hideNativeSplash() {
  if (Platform.OS !== 'web') {
    void SplashScreen.hideAsync().catch(() => {});
  }
}

export function AnimatedSplash({ isAppReady, children }: { isAppReady: boolean; children: ReactNode }) {
  const { scheme } = useTheme();
  const reduceMotion = useReducedMotion();
  const [introDone, setIntroDone] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const opacity = useSharedValue(1);
  const finishIntro = useCallback(() => setIntroDone(true), []);
  const dismiss = useCallback(() => setDismissed(true), []);

  useEffect(() => {
    if (!introDone || !isAppReady || reduceMotion) return;

    opacity.value = withTiming(0, { duration: 300 }, (finished) => {
      if (finished) scheduleOnRN(dismiss);
    });
  }, [dismiss, introDone, isAppReady, opacity, reduceMotion]);

  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const dark = scheme === 'dark';
  const visible = !dismissed && !(reduceMotion && isAppReady);

  return (
    <>
      {/* Mount the navigator immediately so redirects and initial requests can run. */}
      <View
        onLayout={hideNativeSplash}
        style={styles.content}
        pointerEvents={visible ? 'none' : 'auto'}
        accessibilityElementsHidden={visible}
        importantForAccessibility={visible ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </View>
      {visible && (
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: dark ? '#2B2D2F' : '#FFFFFF' }, fade]}
        >
          <AnimatedLogo
            size={140}
            colors={dark ? DARK_COLORS : LIGHT_COLORS}
            onFinish={finishIntro}
            accessibilityLabel="organizer.co"
          />
        </Animated.View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
});
