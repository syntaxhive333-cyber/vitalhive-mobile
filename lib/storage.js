// Token in expo-secure-store (Android Keystore-backed) with AsyncStorage
// fallback if SecureStore is unavailable; app cache + sync queue in AsyncStorage.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'vitalhive.token';

export async function saveToken(token) {
  try {
    if (await SecureStore.isAvailableAsync()) {
      await SecureStore.setItemAsync(TOKEN_KEY, token);
      return 'secure-store';
    }
  } catch (e) { /* fall through */ }
  await AsyncStorage.setItem(TOKEN_KEY, token);
  return 'async-storage-fallback';
}

export async function loadToken() {
  try {
    if (await SecureStore.isAvailableAsync()) {
      const t = await SecureStore.getItemAsync(TOKEN_KEY);
      if (t) return t;
    }
  } catch (e) { /* fall through */ }
  return AsyncStorage.getItem(TOKEN_KEY);
}

export async function clearToken() {
  try { await SecureStore.deleteItemAsync(TOKEN_KEY); } catch (e) { /* ignore */ }
  await AsyncStorage.removeItem(TOKEN_KEY);
}

export async function cacheGet(key, fallback) {
  try {
    const raw = await AsyncStorage.getItem('vitalhive.' + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}

export async function cacheSet(key, value) {
  try { await AsyncStorage.setItem('vitalhive.' + key, JSON.stringify(value)); } catch (e) { /* ignore */ }
}
