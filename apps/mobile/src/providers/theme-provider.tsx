import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme as useSystemColorScheme } from 'react-native';
import { useColorScheme } from 'nativewind';
import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import * as SystemUI from 'expo-system-ui';

import { palette } from '@organizer/ui';
import { preferences } from '@/lib/preferences';

export type ThemePreference = 'system' | 'light' | 'dark';
const THEME_KEY = 'organizer.theme';

interface ThemeContextValue {
  preference: ThemePreference;
  scheme: 'light' | 'dark';
  setPreference: (p: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readPreference(): ThemePreference {
  const saved = preferences.get(THEME_KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { setColorScheme } = useColorScheme();
  const system = useSystemColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>(readPreference);
  // "System" follows the device setting live; resolved here so it works the same on
  // iOS, Android and web.
  const scheme: 'light' | 'dark' = preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;

  // Theme switches instantly through CSS variables; no restart needed.
  useEffect(() => {
    setColorScheme(scheme);
  }, [scheme, setColorScheme]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(palette[scheme].background);
  }, [scheme]);

  const setPreference = useCallback((p: ThemePreference) => {
    preferences.set(THEME_KEY, p);
    setPreferenceState(p);
  }, []);

  const navigationTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    const c = palette[scheme];
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: c.primary,
        background: c.background,
        card: c.background,
        text: c.foreground,
        border: c.border,
        notification: c.destructive,
      },
    };
  }, [scheme]);

  const value = useMemo(() => ({ preference, scheme, setPreference }), [preference, scheme, setPreference]);

  return (
    <ThemeContext.Provider value={value}>
      <NavigationThemeProvider value={navigationTheme}>{children}</NavigationThemeProvider>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
