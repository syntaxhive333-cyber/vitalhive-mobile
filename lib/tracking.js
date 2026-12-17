// Automatic activity tracking — Android Health Connect + background sync.
//
// Architecture:
// - Health Connect (react-native-health-connect 5.x; 6.x needs RN 0.89 while
//   Expo SDK 58 ships RN 0.88) is the source of truth for background counting:
//   the OS/other apps record steps whether VitalHive is open or not, phone in
//   hand or pocket. We only READ: Steps, Distance, ActiveCaloriesBurned,
//   ExerciseSession, Speed, plus BackgroundAccessPermission so the periodic
//   background task may read while the app is closed.
// - The native module is required lazily inside try/catch: its TurboModule
//   lookup throws where the native code is absent (Expo Go, old APK), and
//   that must degrade to the foreground pedometer, never crash.
// - Sync reads today + last 7 days of daily aggregates, merges with
//   server/local totals via max() (no double counting), and POSTs
//   /api/activity with tracking_source:"health_connect".
// - A periodic expo-background-task (WorkManager on Android, minimum
//   interval 60 min here) re-runs the same sync with the stored token.
//   Android may defer background work for battery/Doze reasons — that is an
//   OS decision, so the UI says so honestly and foreground resume syncs too.
import { Linking, Platform } from 'react-native';
import pure from './pure';
import { api, setToken, getToken } from './api';
import { loadToken, cacheGet, cacheSet } from './storage';

const {
  dateKey, addDays, aggregateHealthConnect, mergeTrackedDay,
  buildActivityPayload, hasTrackedData,
} = pure;

export const BACKGROUND_TASK = 'vitalhive-activity-sync';
export const HEALTH_CONNECT_PLAY_URL =
  'https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata';

export const HC_READ_PERMISSIONS = [
  { accessType: 'read', recordType: 'Steps' },
  { accessType: 'read', recordType: 'Distance' },
  { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
  { accessType: 'read', recordType: 'ExerciseSession' },
  { accessType: 'read', recordType: 'Speed' },
];

let hcModule = undefined; // undefined = not tried, null = unavailable
function healthConnect() {
  if (hcModule !== undefined) return hcModule;
  if (Platform.OS !== 'android') { hcModule = null; return hcModule; }
  try {
    // eslint-disable-next-line global-require
    hcModule = require('react-native-health-connect');
  } catch (e) {
    hcModule = null;
  }
  return hcModule;
}

function grantedRecordTypes(granted) {
  return (granted || []).map((g) => g && g.recordType).filter(Boolean);
}
function statusFromGranted(granted) {
  const types = grantedRecordTypes(granted);
  const core = ['Steps', 'Distance', 'ActiveCaloriesBurned', 'ExerciseSession'];
  const connected = core.every((r) => types.includes(r));
  return {
    state: connected ? 'connected' : 'permission_needed',
    granted: types,
    backgroundGranted: types.includes('BackgroundAccessPermission'),
    speedGranted: types.includes('Speed'),
  };
}

// state: connected | permission_needed | unavailable | update_required
export async function getHealthConnectStatus() {
  const hc = healthConnect();
  if (!hc) return { state: 'unavailable', granted: [], backgroundGranted: false };
  try {
    const sdk = await hc.getSdkStatus();
    const S = hc.SdkAvailabilityStatus || {};
    if (sdk === S.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
      return { state: 'update_required', granted: [], backgroundGranted: false };
    }
    if (sdk !== S.SDK_AVAILABLE) {
      return { state: 'unavailable', granted: [], backgroundGranted: false };
    }
    await hc.initialize();
    const granted = await hc.getGrantedPermissions();
    return statusFromGranted(granted);
  } catch (e) {
    return { state: 'unavailable', granted: [], backgroundGranted: false, error: String(e && e.message || e) };
  }
}

// Shows the Health Connect permission sheet. Returns the resulting status;
// state 'denied' when the user did not grant the core read permissions.
export async function requestHealthConnectPermissions() {
  const hc = healthConnect();
  if (!hc) return { state: 'unavailable', granted: [], backgroundGranted: false };
  const before = await getHealthConnectStatus();
  if (before.state === 'unavailable' || before.state === 'update_required') return before;
  try {
    await hc.initialize();
    let wantBackground = false;
    try {
      if (hc.getFeatureStatus && hc.HealthConnectFeature && hc.FeatureStatus) {
        const feature = await hc.getFeatureStatus(hc.HealthConnectFeature.READ_HEALTH_DATA_IN_BACKGROUND);
        wantBackground = feature === hc.FeatureStatus.AVAILABLE;
      }
    } catch (e) { wantBackground = false; }
    const request = wantBackground
      ? HC_READ_PERMISSIONS.concat([{ accessType: 'read', recordType: 'BackgroundAccessPermission' }])
      : HC_READ_PERMISSIONS;
    let granted;
    try {
      granted = await hc.requestPermission(request);
    } catch (e) {
      // Older Health Connect builds may reject the background permission in
      // the same sheet; foreground reads are still worth having.
      granted = await hc.requestPermission(HC_READ_PERMISSIONS);
    }
    const status = statusFromGranted(granted);
    if (status.state !== 'connected') return { ...status, state: 'denied' };
    return status;
  } catch (e) {
    return { state: 'denied', granted: [], backgroundGranted: false, error: String(e && e.message || e) };
  }
}

export function openHealthConnectSettings() {
  const hc = healthConnect();
  try {
    if (hc && hc.openHealthConnectSettings) { hc.openHealthConnectSettings(); return true; }
  } catch (e) { /* fall through */ }
  return false;
}
export function openHealthConnectPlayStore() {
  return Linking.openURL(HEALTH_CONNECT_PLAY_URL).catch(() => {});
}

function startOfDayLocal(key) {
  const d = new Date(key + 'T00:00:00');
  return d;
}

// Read daily aggregates for the last `days` days (today included).
export async function readHealthConnectDays(days = 7) {
  const hc = healthConnect();
  if (!hc) throw new Error('Health Connect unavailable');
  await hc.initialize();
  const todayKey = dateKey(new Date());
  const start = startOfDayLocal(addDays(todayKey, -(days - 1)));
  const timeRangeFilter = {
    operator: 'between',
    startTime: start.toISOString(),
    endTime: new Date().toISOString(),
  };
  const slicer = { period: 'DAYS', length: 1 };
  const buckets = async (recordType) => {
    try {
      return await hc.aggregateGroupByPeriod({ recordType, timeRangeFilter, timeRangeSlicer: slicer });
    } catch (e) {
      return []; // e.g. Speed not granted / not recorded — other types still sync
    }
  };
  const [stepsBuckets, distanceBuckets, caloriesBuckets, exerciseBuckets, speedBuckets] =
    await Promise.all([
      buckets('Steps'), buckets('Distance'), buckets('ActiveCaloriesBurned'),
      buckets('ExerciseSession'), buckets('Speed'),
    ]);
  let exerciseRecords = [];
  try {
    const res = await hc.readRecords('ExerciseSession', { timeRangeFilter });
    exerciseRecords = (res && res.records) || [];
  } catch (e) { exerciseRecords = []; }
  return aggregateHealthConnect({
    stepsBuckets, distanceBuckets, caloriesBuckets, exerciseBuckets, speedBuckets, exerciseRecords,
  });
}

// Full sync: Health Connect -> merge max() with existing/server -> POST.
// Never throws for missing token/permissions; returns a result object the UI
// (or background task) can report honestly.
// options: { existingDays, days, postDay(payload)->Promise, fetchServer }
export async function syncHealthConnect(options = {}) {
  const status = await getHealthConnectStatus();
  if (status.state !== 'connected') {
    return { ok: false, state: status.state, posted: 0, days: {}, status };
  }
  let tracked;
  try {
    tracked = await readHealthConnectDays(options.days || 7);
  } catch (e) {
    return { ok: false, state: 'error', posted: 0, days: {}, status, error: String(e && e.message || e) };
  }

  if (!getToken()) {
    const token = await loadToken().catch(() => null);
    if (token) setToken(token);
  }
  const existing = { ...(options.existingDays || {}) };
  if (options.fetchServer !== false && getToken()) {
    try {
      const res = await api.activity(7);
      (res.days || res.activity || []).forEach((d) => {
        if (d && d.date) existing[d.date] = mergeTrackedDay(existing[d.date] || d, d);
      });
    } catch (e) { /* offline: local totals still merge safely via max() */ }
  }

  const todayKey = dateKey(new Date());
  if (!tracked[todayKey]) tracked[todayKey] = pure.emptyTrackedDay(todayKey);
  const merged = {};
  const payloads = [];
  Object.keys(tracked).sort().forEach((date) => {
    const day = mergeTrackedDay(existing[date], tracked[date]);
    merged[date] = day;
    if (hasTrackedData(tracked[date]) || date === todayKey) {
      payloads.push(buildActivityPayload(day, 'health_connect'));
    }
  });

  let posted = 0;
  const failures = [];
  const postDay = options.postDay || (getToken()
    ? (payload) => api.postActivity(payload)
    : null);
  if (postDay) {
    for (const payload of payloads) {
      try {
        await postDay(payload);
        posted++;
      } catch (e) {
        failures.push({ date: payload.date, error: String(e && e.message || e) });
      }
    }
  }
  const lastSynced = posted > 0 || !postDay ? new Date().toISOString() : null;
  if (lastSynced) {
    await cacheSet('tracking', {
      lastSynced, state: 'connected', backgroundGranted: status.backgroundGranted,
    }).catch(() => {});
  }
  return {
    ok: failures.length === 0,
    state: 'connected',
    status,
    days: merged,
    payloads,
    posted,
    failures,
    lastSynced,
    queuedOnly: !postDay,
  };
}

// --- Background task -------------------------------------------------------
// defineTask MUST run at top level so a headless background launch registers
// the handler before any component mounts; index.js imports this module
// first. Guarded so Expo Go / old builds without the native modules degrade
// quietly instead of crashing on import.
try {
  // eslint-disable-next-line global-require
  const TaskManager = require('expo-task-manager');
  // eslint-disable-next-line global-require
  const BackgroundTask = require('expo-background-task');
  TaskManager.defineTask(BACKGROUND_TASK, async () => {
    try {
      const token = await loadToken().catch(() => null);
      if (!token) return BackgroundTask.BackgroundTaskResult.Success; // signed out: nothing to do
      setToken(token);
      const cachedDays = await cacheGet('days', {}).catch(() => ({}));
      const result = await syncHealthConnect({ existingDays: cachedDays || {} });
      if (result.days && Object.keys(result.days).length) {
        const next = { ...(cachedDays || {}) };
        Object.keys(result.days).forEach((date) => {
          next[date] = { ...(next[date] || {}), ...result.days[date] };
        });
        await cacheSet('days', next).catch(() => {});
      }
      return result.ok
        ? BackgroundTask.BackgroundTaskResult.Success
        : BackgroundTask.BackgroundTaskResult.Failed;
    } catch (e) {
      // Background work must never crash the process; Android will retry on
      // its own schedule and foreground resume syncs as well.
      try { return BackgroundTask.BackgroundTaskResult.Failed; } catch (err) { return 2; }
    }
  });
} catch (e) { /* native task modules unavailable in this build */ }

// Register the periodic background sync (idempotent). Android/WorkManager
// treats minimumInterval as a floor and may defer runs to save battery.
export async function registerBackgroundSync() {
  try {
    // eslint-disable-next-line global-require
    const TaskManager = require('expo-task-manager');
    // eslint-disable-next-line global-require
    const BackgroundTask = require('expo-background-task');
    const status = await BackgroundTask.getStatusAsync();
    if (status !== BackgroundTask.BackgroundTaskStatus.Available) return false;
    const already = await TaskManager.isTaskRegisteredAsync(BACKGROUND_TASK);
    if (!already) {
      await BackgroundTask.registerTaskAsync(BACKGROUND_TASK, { minimumInterval: 60 });
    }
    return true;
  } catch (e) {
    return false;
  }
}
