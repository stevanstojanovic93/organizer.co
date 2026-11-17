import * as SecureStore from 'expo-secure-store';

// Session storage backed by the iOS Keychain / Android Keystore. SecureStore values are
// limited in size, and a Supabase session can exceed that, so values are split into chunks.

const CHUNK_SIZE = 1800;
const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

const countKey = (key: string) => `${key}.chunks`;
const chunkKey = (key: string, i: number) => `${key}.${i}`;

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const count = await SecureStore.getItemAsync(countKey(key), options);
    if (!count) return null;
    const parts: string[] = [];
    for (let i = 0; i < Number(count); i++) {
      const part = await SecureStore.getItemAsync(chunkKey(key, i), options);
      if (part === null) return null;
      parts.push(part);
    }
    return parts.join('');
  },

  async setItem(key: string, value: string): Promise<void> {
    await this.removeItem(key);
    const chunks = Math.ceil(value.length / CHUNK_SIZE) || 1;
    for (let i = 0; i < chunks; i++) {
      await SecureStore.setItemAsync(chunkKey(key, i), value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE), options);
    }
    await SecureStore.setItemAsync(countKey(key), String(chunks), options);
  },

  async removeItem(key: string): Promise<void> {
    const count = await SecureStore.getItemAsync(countKey(key), options);
    if (count) {
      for (let i = 0; i < Number(count); i++) await SecureStore.deleteItemAsync(chunkKey(key, i), options);
    }
    await SecureStore.deleteItemAsync(countKey(key), options);
  },
};
