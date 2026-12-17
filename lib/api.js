// VitalHive API client — shared contract with the web/admin track.
// Base URL: EXPO_PUBLIC_API_URL env, else app.json extra.apiUrl, else default.
import Constants from 'expo-constants';

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  Constants.expoConfig?.extra?.apiUrl ||
  'https://vitalhive-web.vercel.app';

export class ApiError extends Error {
  constructor(message, { status = 0, code = '' } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.isDbPending = status === 503 || code === 'database_pending';
    this.isOffline = status === 0;
  }
}

let authToken = null;
export function setToken(token) { authToken = token || null; }
export function getToken() { return authToken; }

async function request(path, { method = 'GET', body, auth = true, timeoutMs = 15000 } = {}) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  let res;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(auth && authToken ? { Authorization: 'Bearer ' + authToken } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller ? controller.signal : undefined,
    });
  } catch (e) {
    throw new ApiError('No connection to VitalHive servers. Working offline on this phone.', { status: 0, code: 'offline' });
  } finally {
    if (timer) clearTimeout(timer);
  }
  let data = null;
  try { data = await res.json(); } catch (e) { /* non-JSON response */ }
  if (!res.ok || (data && data.ok === false)) {
    const code = (data && (data.code || data.error)) || '';
    const message =
      res.status === 503 || code === 'database_pending'
        ? 'Database connection pending on the server.'
        : (data && data.error) || ('Request failed (' + res.status + ')');
    throw new ApiError(message, { status: res.status, code: String(code) });
  }
  return data || { ok: true };
}

export const api = {
  health: () => request('/api/health', { auth: false }),
  signup: (name, email, password) =>
    request('/api/auth/signup', { method: 'POST', auth: false, body: { name, email, password, platform: 'android' } }),
  login: (email, password) =>
    request('/api/auth/login', { method: 'POST', auth: false, body: { email, password, platform: 'android' } }),
  me: () => request('/api/auth/me'),
  updateProfile: (profile) => request('/api/profile', { method: 'PUT', body: profile }),
  activity: (days = 7) => request('/api/activity?days=' + days),
  postActivity: (day) => request('/api/activity', { method: 'POST', body: day }),
  event: (type, metadata) => request('/api/events', { method: 'POST', body: { type, metadata: metadata || {} } }),
  coachPlan: (kind) => request('/api/coach?kind=' + kind),
  coachChat: (message) => request('/api/coach', { method: 'POST', body: { message } }),
  foods: (q) => request('/api/foods?q=' + encodeURIComponent(q || '')),
  logFood: (entry) => request('/api/food-log', { method: 'POST', body: entry }),
  // AI food-photo scan (server-side Gemini; no AI key ever ships in the app).
  foodScan: (imageBase64, mimeType) =>
    request('/api/food-scan', { method: 'POST', body: { imageBase64, mimeType }, timeoutMs: 45000 }),
  medicines: () => request('/api/medicines'),
  addMedicine: (med) => request('/api/medicines', { method: 'POST', body: med }),
  deleteMedicine: (id) => request('/api/medicines?id=' + encodeURIComponent(id), { method: 'DELETE' }),
};
