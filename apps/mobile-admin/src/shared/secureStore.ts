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
 * without the native module use a separate AsyncStorage namespace so testing
 * stays simple and the old plaintext key can still be removed.
 */
import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDevBuild } from '../config';

type NativeSecureStore = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
};

const native: NativeSecureStore | undefined = NativeModules.SalonSecureStore;
const DEV_BUILD = isDevBuild();
const DEV_FALLBACK_PREFIX = 'salonpro.devFallback.';

/** In-memory fallback when no secure native store exists in a release build. */
const memory = new Map<string, string>();

function devFallbackKey(key: string): string {
  return `${DEV_FALLBACK_PREFIX}${key}`;
}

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
      return await AsyncStorage.getItem(devFallbackKey(key));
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
      if (value === null) await AsyncStorage.removeItem(devFallbackKey(key));
      else await AsyncStorage.setItem(devFallbackKey(key), value);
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
 * once, then remove the old plaintext copy in every mode.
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
  if (!existing) await setSecureItem(key, legacy);
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    /* ignore */
  }
  return existing ?? legacy;
}
