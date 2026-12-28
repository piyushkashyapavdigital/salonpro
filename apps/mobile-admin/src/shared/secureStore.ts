/* ------------------------------------------------------------------
 * GENERATED FILE — do not edit here.
 * Source: apps/mobile-shared/src/secureStore.ts
 * Re-run: bash scripts/sync-mobile-shared.sh
 * ------------------------------------------------------------------ */
/**
 * Secure storage for the session token.
 *
 * On a real device the token is encrypted with an Android Keystore key (native
 * module `SalonSecureStore`) or stored in the iOS Keychain by the host app.
 * AsyncStorage is never used for the token in a release build: there the
 * wrapper fails closed to an in-memory value. Development builds (and Jest)
 * keep the old AsyncStorage path so testing stays simple.
 */
import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

type NativeSecureStore = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
};

const native: NativeSecureStore | undefined = NativeModules.SalonSecureStore;
const DEV_BUILD = typeof __DEV__ !== 'undefined' && __DEV__;

/** In-memory fallback when no secure native store exists in a release build. */
const memory = new Map<string, string>();

export async function getSecureItem(key: string): Promise<string | null> {
  if (native) {
    try {
      return await native.getItem(key);
    } catch {
      return null;
    }
  }
  if (DEV_BUILD) {
    try {
      return await AsyncStorage.getItem(key);
    } catch {
      return null;
    }
  }
  return memory.get(key) ?? null;
}

export async function setSecureItem(key: string, value: string | null): Promise<void> {
  if (native) {
    try {
      if (value === null) await native.deleteItem(key);
      else await native.setItem(key, value);
      return;
    } catch {
      /* fall through to the fallback below */
    }
  }
  if (DEV_BUILD) {
    try {
      if (value === null) await AsyncStorage.removeItem(key);
      else await AsyncStorage.setItem(key, value);
    } catch {
      /* the session simply will not persist */
    }
    return;
  }
  if (value === null) memory.delete(key);
  else memory.set(key, value);
}

/**
 * Move a token saved by an older build (plain AsyncStorage) into secure storage
 * once, then remove the old copy.
 */
export async function migrateLegacyItem(key: string): Promise<string | null> {
  let legacy: string | null = null;
  try {
    legacy = await AsyncStorage.getItem(key);
  } catch {
    legacy = null;
  }
  if (!legacy) return getSecureItem(key);
  const existing = await getSecureItem(key);
  if (existing) {
    try {
      await AsyncStorage.removeItem(key);
    } catch {
      /* ignore */
    }
    return existing;
  }
  await setSecureItem(key, legacy);
  if (native || !DEV_BUILD) {
    try {
      await AsyncStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
  return legacy;
}
