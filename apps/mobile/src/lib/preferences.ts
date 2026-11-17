import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// Small synchronous key-value store for UI preferences (language, theme) that must be
// known before the first render. Secrets never go here.

export const preferences = {
  get(key: string): string | null {
    if (Platform.OS === 'web') {
      try {
        return globalThis.localStorage?.getItem(key) ?? null;
      } catch {
        return null;
      }
    }
    return SecureStore.getItem(key);
  },
  set(key: string, value: string): void {
    if (Platform.OS === 'web') {
      try {
        globalThis.localStorage?.setItem(key, value);
      } catch {
        // storage unavailable (private mode); the preference lasts for this session only
      }
      return;
    }
    SecureStore.setItem(key, value);
  },
};
