/**
 * Rally API client — Stage 7.5. Thin fetch wrapper: builds requests against
 * EXPO_PUBLIC_API_URL, attaches the in-memory access token, and on a 401
 * attempts exactly one refresh + one retry before forcing a logout. The
 * access token lives only in memory (this module's closure) — it is never
 * persisted. The refresh token lives only in expo-secure-store, never in
 * AsyncStorage-persisted Zustand state (these are credentials, not app
 * state).
 *
 * No import of src/store/auth.ts here on purpose — auth.ts imports this
 * module, so the reverse would be circular. Auth.ts registers itself via
 * `registerAuthFailureHandler` at module load instead.
 */
import * as SecureStore from 'expo-secure-store';
import { useToastStore } from '@/store/toast';
import { ApiError, networkError, parseErrorResponse } from './errors';
import { TokenPair } from './types';

const REFRESH_TOKEN_KEY = 'rally.refreshToken';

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
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
  } else {
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  }
}

export async function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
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
