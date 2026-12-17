// OTA updates via expo-updates (EAS Update), same pattern as ConvertHive.
// In Expo Go / dev, Updates.isEnabled is false and we explain gracefully.
import * as Updates from 'expo-updates';
import Constants from 'expo-constants';

export function updateInfo() {
  return {
    enabled: !!Updates.isEnabled,
    appVersion: Constants.expoConfig?.version || '1.0.0',
    runtimeVersion: Updates.runtimeVersion || 'appVersion',
    channel: Updates.channel || '—',
    updateId: Updates.updateId || 'embedded (original install)',
    createdAt: Updates.createdAt ? new Date(Updates.createdAt).toLocaleString() : '—',
  };
}

export async function checkForUpdate(isOnline) {
  if (!Updates.isEnabled) {
    return { status: 'disabled', message: 'OTA updates activate in the installed app build (not Expo Go).' };
  }
  if (isOnline === false) {
    return { status: 'offline', message: 'You are offline. Connect to the internet to check for updates.' };
  }
  try {
    const result = await Updates.checkForUpdateAsync();
    if (result.isAvailable) return { status: 'available', message: 'A new update is available.' };
    return { status: 'none', message: 'You already have the latest version.' };
  } catch (e) {
    return { status: 'error', message: 'Update check failed: ' + (e.message || e) };
  }
}

export async function downloadUpdate(onProgress) {
  if (onProgress) onProgress('downloading');
  const result = await Updates.fetchUpdateAsync();
  if (onProgress) onProgress('downloaded');
  return result;
}

export async function restartToInstall() {
  await Updates.reloadAsync();
}

export async function launchUpdateCheck() {
  if (!Updates.isEnabled) return 'disabled';
  try {
    const result = await Updates.checkForUpdateAsync();
    return result.isAvailable ? 'available' : 'none';
  } catch (e) {
    return 'error';
  }
}
