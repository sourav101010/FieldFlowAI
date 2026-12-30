// Small values kept on the phone. The sign-in token must be encrypted, so everything goes to the secure store.
import * as SecureStore from "expo-secure-store";

export const storage = {
  get(key: string): string | null {
    try { return SecureStore.getItem(key); } catch { return null; } // unreadable after a phone backup is restored
  },
  set(key: string, value: string) { SecureStore.setItem(key, value); },
  remove(key: string) { SecureStore.deleteItemAsync(key).catch(() => {}); },
};
