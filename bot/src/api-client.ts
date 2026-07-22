import { config } from './config';

export class RallyApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'RallyApiError';
  }
}

export interface RallySessionUser {
  id: string;
  name: string;
  locale: string;
  [key: string]: unknown;
}

interface BotSessionResponse {
  user: RallySessionUser;
  tokens: { accessToken: string; refreshToken: string };
}

/** Thin fetch wrapper — mirrors src/api/client.ts's apiFetch shape for the
 *  mobile app, minus the token-persistence machinery this stateless service
 *  doesn't need. No business logic here; every call hits a real endpoint. */
export async function callApi<T>(
  path: string,
  opts: {
    method?: string;
    body?: unknown;
    accessToken?: string;
    headers?: Record<string, string>;
  } = {},
): Promise<T> {
  const { method = 'GET', body, accessToken, headers: extraHeaders } = opts;
  const headers: Record<string, string> = { ...extraHeaders };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const res = await fetch(`${config.rallyApiUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new RallyApiError(res.status, text || res.statusText);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

interface CachedSession {
  accessToken: string;
  userId: string;
  user: RallySessionUser;
  expiresAt: number;
}

// Minting a session is a real DB write (a new Session row) — cache briefly
// per Telegram user so a burst of button taps doesn't create one per tap.
// Well under JWT_ACCESS_TTL (15m default) so a stale cached token never
// outlives the real access token it wraps.
const SESSION_CACHE_TTL_MS = 5 * 60_000;
const sessionCache = new Map<string, CachedSession>();

/**
 * Resolves a Telegram user id to a real Rally session by calling the
 * bot-session bridge (api/src/auth/bot-session.controller.ts). Throws
 * RallyApiError(404) if this Telegram user has no linked Rally account —
 * callers should catch this and tell the user to link Telegram in
 * Settings or sign up first, never fabricate a session.
 */
export async function getUserSession(
  telegramUserId: string,
): Promise<CachedSession> {
  const cached = sessionCache.get(telegramUserId);
  if (cached && cached.expiresAt > Date.now()) return cached;

  const res = await callApi<BotSessionResponse>('/auth/telegram/bot-session', {
    method: 'POST',
    body: { telegramUserId },
    headers: withServiceToken(),
  });

  const session: CachedSession = {
    accessToken: res.tokens.accessToken,
    userId: res.user.id,
    user: res.user,
    expiresAt: Date.now() + SESSION_CACHE_TTL_MS,
  };
  sessionCache.set(telegramUserId, session);
  return session;
}

/** Calls a Rally API endpoint as the acting Telegram user — the one path
 *  every real bot flow (menus, Accept/Decline, schedule, score, /start
 *  join_<communityId>) should go through, per CLAUDE.md's "bot never
 *  reimplements business logic" rule: this only resolves identity, the
 *  actual decision always happens in the real endpoint. */
export async function callApiAsUser<T>(
  telegramUserId: string,
  path: string,
  opts: { method?: string; body?: unknown } = {},
): Promise<T> {
  const session = await getUserSession(telegramUserId);
  return callApi<T>(path, { ...opts, accessToken: session.accessToken });
}

/** Sets the X-Bot-Service-Token header the bot-session bridge requires. */
export function withServiceToken(headers: Record<string, string> = {}) {
  return { ...headers, 'X-Bot-Service-Token': config.rallyServiceToken };
}
