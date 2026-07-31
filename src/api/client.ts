/**
 * Rally API client — Stage 7.5. Thin fetch wrapper: builds requests against
 * EXPO_PUBLIC_API_URL, attaches the in-memory access token, and on a 401
 * attempts exactly one refresh + one retry before forcing a logout. The
 * access token lives only in memory (this module's closure) — it is never
 * persisted. The refresh token lives in expo-secure-store on native, never
 * in AsyncStorage-persisted Zustand state (these are credentials, not app
 * state).
 *
 * Stage 8 deliverable 6 — a real gap found while getting the Mini App's
 * web build to actually boot: expo-secure-store has NO web implementation
 * at all (its own native binding module resolves to a literal `{}` on web,
 * by Expo's own design — see node_modules/expo-secure-store/src/
 * ExpoSecureStore.web.ts), so every SecureStore call throws on web. Since
 * this module's `getRefreshToken()` runs unconditionally during session
 * bootstrap, that exception permanently blocked `hydrated` from ever
 * becoming true on web — the app never got past its splash gate.
 * `localStorage` is the pragmatic, standard web fallback for this exact
 * situation (same trade-off most web SPAs make); still same-origin-scoped,
 * never sent anywhere but this domain's own `fetch` calls.
 *
 * No import of src/store/auth.ts here on purpose — auth.ts imports this
 * module, so the reverse would be circular. Auth.ts registers itself via
 * `registerAuthFailureHandler` at module load instead.
 */
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { useToastStore } from '@/store/toast';
import { ApiError, networkError, parseErrorResponse } from './errors';
import { TokenPair } from './types';

const REFRESH_TOKEN_KEY = 'rally.refreshToken';

async function setSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    window.localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function deleteSecureItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    window.localStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

async function getSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return window.localStorage.getItem(key);
  }
  return SecureStore.getItemAsync(key);
}

let accessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let authFailureHandler: (() => void) | null = null;

export function registerAuthFailureHandler(handler: () => void) {
  authFailureHandler = handler;
}

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export async function setRefreshToken(token: string | null): Promise<void> {
  if (token) {
    await setSecureItem(REFRESH_TOKEN_KEY, token);
  } else {
    await deleteSecureItem(REFRESH_TOKEN_KEY);
  }
}

export async function getRefreshToken(): Promise<string | null> {
  return getSecureItem(REFRESH_TOKEN_KEY);
}

export async function setTokens(tokens: TokenPair): Promise<void> {
  setAccessToken(tokens.accessToken);
  await setRefreshToken(tokens.refreshToken);
}

export async function clearTokens(): Promise<void> {
  setAccessToken(null);
  await setRefreshToken(null);
}

function baseUrl(): string {
  const url = process.env.EXPO_PUBLIC_API_URL;
  if (!url) {
    throw new Error('EXPO_PUBLIC_API_URL is not set — copy .env.example to .env and restart the dev server.');
  }
  return url;
}

/** Roadmap V2 B12 — src/lib/realtime.ts needs the same base URL apiFetch
 *  builds against, to point socket.io-client at the same backend. */
export function apiBaseUrl(): string {
  return baseUrl();
}

/** Calls POST /auth/refresh and persists the rotated token pair. Returns
 *  the new access token, or null if there's no refresh token / it was
 *  rejected. Exported so auth.ts can proactively reconcile the session on
 *  app boot, not just react to a 401 from some other request. */
export async function refreshSession(): Promise<string | null> {
  return refreshOnce();
}

async function doRefresh(): Promise<string | null> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return null;
  try {
    const res = await fetch(`${baseUrl()}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return null;
    const tokens = (await res.json()) as TokenPair;
    await setTokens(tokens);
    return tokens.accessToken;
  } catch {
    return null;
  }
}

/** Concurrent 401s (and any boot-time call) share a single in-flight
 *  refresh attempt. */
function refreshOnce(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = doRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export interface ApiFetchOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT';
  body?: unknown;
  /** Attach the access token + participate in 401-refresh. Default true. */
  auth?: boolean;
  /** Auto-toast a network-level (status 0) failure. Default true. */
  toastOnNetworkError?: boolean;
  /** Internal — prevents the refresh call itself from recursing. */
  _isRetry?: boolean;
}

export async function apiFetch<T>(path: string, opts: ApiFetchOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true, toastOnNetworkError = true, _isRetry = false } = opts;

  // Captured before the request, not re-read after: a request that never
  // carried a token in the first place (e.g. a mocked Telegram-only
  // session, which never has a real access token — see src/store/auth.ts)
  // shouldn't trigger the refresh-and-force-logout path on 401. There was
  // no real session to expire.
  const hadToken = auth && !!accessToken;

  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let response: Response;
  try {
    response = await fetch(`${baseUrl()}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    const apiErr = networkError(err);
    if (toastOnNetworkError) useToastStore.getState().show('toast_network_error', 'error');
    throw apiErr;
  }

  if (response.status === 401 && hadToken && !_isRetry) {
    const newToken = await refreshOnce();
    if (newToken) {
      return apiFetch<T>(path, { ...opts, _isRetry: true });
    }
    await clearTokens();
    authFailureHandler?.();
    throw new ApiError(401, 'Session expired');
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export interface ApiUploadOptions {
  toastOnNetworkError?: boolean;
  _isRetry?: boolean;
}

/**
 * Multipart POST — separate from apiFetch because that one always
 * JSON-serializes the body and sets Content-Type: application/json, which
 * would break a FormData upload (the browser/RN runtime must set the
 * multipart boundary itself). Same auth/refresh/error handling as apiFetch,
 * just POST + FormData instead of any-method + JSON. Phase 1's avatar/cover
 * photo upload (api/src/media) is the only caller today.
 */
export async function apiUpload<T>(
  path: string,
  formData: FormData,
  opts: ApiUploadOptions = {},
): Promise<T> {
  const { toastOnNetworkError = true, _isRetry = false } = opts;
  const hadToken = !!accessToken;

  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let response: Response;
  try {
    response = await fetch(`${baseUrl()}${path}`, { method: 'POST', headers, body: formData });
  } catch (err) {
    const apiErr = networkError(err);
    if (toastOnNetworkError) useToastStore.getState().show('toast_network_error', 'error');
    throw apiErr;
  }

  if (response.status === 401 && hadToken && !_isRetry) {
    const newToken = await refreshOnce();
    if (newToken) {
      return apiUpload<T>(path, formData, { ...opts, _isRetry: true });
    }
    await clearTokens();
    authFailureHandler?.();
    throw new ApiError(401, 'Session expired');
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  return (await response.json()) as T;
}
