/**
 * Rally session store — Stage 7.5. Email/mobile/link/onboarding/settings
 * actions call the real backend (api/) via src/api/client.ts. Telegram
 * signup/login/link stay fully mocked, deliberately: real Telegram
 * `initData` can only be produced by an actual Telegram client (Login
 * Widget or Mini App), which doesn't exist until Stage 8's Mini App does.
 * Don't half-wire a real /auth/* call for Telegram — it can't work outside
 * Telegram, and Stage 8 replaces this block wholesale.
 *
 * `accountBook`/`knownIdentifiers` used to simulate the entire backend
 * locally (Stage 6). Now that email/mobile/link are real, they're kept
 * ONLY for the three Telegram mock functions below, so a second "Continue
 * with Telegram" in the same install still finds the same demo account —
 * exactly the property AUTH-DONE.md documented and this stage doesn't
 * change for Telegram. A mock-Telegram session has no real refresh token
 * (nothing was ever sent to /auth/*), so it's never included in the boot-
 * time reconcile-with-server pass below; it just trusts the persisted
 * user, same as before.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n, { applyLocaleDirection, currentLocale, LOCALES, LocaleId, setCalendarSystem } from '@/i18n';
import {
  apiFetch, clearTokens, getAccessToken, getRefreshToken, refreshSession,
  registerAuthFailureHandler, setTokens,
} from '@/api/client';
import { ApiError } from '@/api/errors';
import { isTelegramWebApp } from '@/telegram/webapp';
import type {
  AuthMethodType, AuthResult, CalendarSystem, ChallengePolicy,
  NotificationCategory, OtpRequestResult, SessionUserDto, SportId, Visibility,
} from '@/api/types';

export type { AuthMethodType, CalendarSystem, ChallengePolicy, NotificationCategory, Visibility };
export type SessionUser = SessionUserDto;
export type AuthMethod = SessionUserDto['authMethods'][number];

export type SessionStatus = 'guest' | 'authenticating' | 'authed';

/* ------------------------------------------------------------------ */
/* Mock Telegram identity — Stage 8 replaces this block entirely.      */
/* ------------------------------------------------------------------ */
// MOCK — Stage 8: real value comes from Telegram's signed initData payload
// (Mini App) / getMe() (bot), not a hardcoded demo profile. Kept fully
// local (never touches api/) because a real initData payload can only be
// produced by an actual Telegram client, which doesn't exist yet.
const MOCK_TELEGRAM_PROFILE = { name: 'Amir Hosseini', initials: 'AH', tone: 'a3', telegramId: 'tg_demo_812' };
// MOCK — Stage 8: real value is the Bot API's getUserProfilePhotos() result,
// downloaded once and stored as Rally's own asset (Telegram doc §4.1 —
// "not hot-linked, since a Telegram photo can change or be removed later").
const MOCK_TELEGRAM_AVATAR_URL = 'mock-asset://telegram-avatar-demo';

function newMockUserId(): string {
  return `mock_tg_${Date.now()}_${Math.round(Math.random() * 1e4)}`;
}
function defaultNotifications(): Record<NotificationCategory, boolean> {
  return { challenges: true, messages: true, competitions: true, community: true };
}
function baseMockUserDefaults(locale: LocaleId) {
  return {
    locale,
    calendarSystem: (locale === 'fa' ? 'jalali' : 'gregorian') as CalendarSystem,
    onboarded: false,
    profileVisibility: 'public' as Visibility,
    coachVisibility: 'private' as Visibility,
    challengePolicy: 'anyone' as ChallengePolicy,
    notifications: defaultNotifications(),
    sports: [] as Array<{ sport: SportId; level: number }>,
    city: '',
    bio: '',
  };
}

interface AuthState {
  status: SessionStatus;
  user: SessionUser | null;
  hasSeenLanguageScreen: boolean;
  hydrated: boolean;
  /** Telegram-mock-only local "backend" — see the file header comment.
   *  Never written to by any real (email/mobile/link) action. */
  accountBook: Record<string, SessionUser>;
  knownIdentifiers: Record<string, string>;

  markLanguageScreenSeen: () => void;
  beginAuthenticating: () => void;

  requestOtp: (method: 'email' | 'mobile', identifier: string) => Promise<OtpRequestResult>;
  signupEmail: (email: string, name: string, password: string, code: string) => Promise<void>;
  signupMobile: (mobile: string, name: string, password: string, code: string) => Promise<void>;
  /** The everyday login path for email/mobile — no OTP involved. */
  loginWithPassword: (method: 'email' | 'mobile', identifier: string, password: string) => Promise<void>;
  /** Stage 8 — real Telegram Mini App login/signup via HMAC-verified
   *  initData. See loginWithTelegramWebApp's implementation comment. */
  loginWithTelegramWebApp: (initData: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (identifier: string, code: string, newPassword: string) => Promise<void>;
  deleteAccount: () => Promise<void>;

  linkAuthMethod: (type: 'email' | 'mobile', identifier: string, code: string) => Promise<void>;
  /** Returns false (and does nothing) if this would remove the last method. */
  unlinkAuthMethod: (type: AuthMethodType) => Promise<boolean>;

  completeOnboarding: (data: {
    sports: Array<{ sport: SportId; level: number }>; city: string; bio: string;
    avatarUrl?: string | null; avatarSource?: SessionUser['avatarSource'];
  }) => Promise<void>;

  updateName: (name: string) => Promise<void>;
  updateAvatar: (source: SessionUser['avatarSource'], url: string | null) => Promise<void>;
  setProfileVisibility: (v: Visibility) => Promise<void>;
  setCoachVisibility: (v: Visibility) => Promise<void>;
  setChallengePolicy: (v: ChallengePolicy) => Promise<void>;
  setNotificationPref: (cat: NotificationCategory, on: boolean) => Promise<void>;
  setCalendarSystemPref: (cal: CalendarSystem) => Promise<void>;
  setUserLocale: (locale: LocaleId) => Promise<void>;

  /* Telegram — fully mocked, see file header comment. */
  mockSignupTelegram: () => void;
  mockLoginTelegram: () => void;
  linkTelegram: () => void;
}

async function applySession(set: (partial: Partial<AuthState>) => void, result: AuthResult) {
  await setTokens(result.tokens);
  set({ status: 'authed', user: result.user });
  setCalendarSystem(result.user.calendarSystem);
  // app/_layout.tsx's own effect re-resolves the active screen whenever the
  // active Stack.Protected group changes — no explicit navigation needed here.
}

/** Every real (non-Telegram) profile-field change funnels through PATCH
 *  /me — mirrors UpdateMeDto's bundled shape instead of one mock setter
 *  each. Network failures are already auto-toasted by apiFetch; a
 *  preference toggle that didn't round-trip just doesn't move, which is
 *  correct (no optimistic update to roll back).
 *
 *  A mock-Telegram session (see file header) has no real access token, so
 *  there's no server-side account to PATCH — apply the patch locally
 *  instead, same as Stage 6's mock did, rather than firing a request that
 *  can only 401. */
async function patchMe(
  set: (partial: Partial<AuthState>) => void,
  get: () => AuthState,
  patch: Partial<Omit<SessionUserDto, 'notifications'>> & { notifications?: Partial<Record<NotificationCategory, boolean>> },
): Promise<void> {
  const current = get().user;
  if (!current) return;
  if (!getAccessToken()) {
    const notifications = patch.notifications
      ? { ...current.notifications, ...patch.notifications }
      : current.notifications;
    set({ user: { ...current, ...patch, notifications } });
    return;
  }
  try {
    const updated = await apiFetch<SessionUserDto>('/me', { method: 'PATCH', body: patch });
    set({ user: updated });
  } catch {
    // network errors are already toasted by apiFetch; a validation error
    // here would mean a bad enum value, which the app never sends.
  }
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      status: 'guest',
      user: null,
      hasSeenLanguageScreen: false,
      hydrated: false,
      accountBook: {},
      knownIdentifiers: {},

      markLanguageScreenSeen: () => set({ hasSeenLanguageScreen: true }),
      beginAuthenticating: () => set({ status: 'authenticating' }),

      requestOtp: async (method, identifier) => {
        return apiFetch<OtpRequestResult>('/auth/otp/request', { method: 'POST', body: { method, identifier }, auth: false });
      },

      signupEmail: async (email, name, password, code) => {
        const result = await apiFetch<AuthResult>('/auth/signup', {
          method: 'POST', auth: false,
          body: { method: 'email', email, name, password, code },
        });
        await applySession(set, result);
      },

      signupMobile: async (mobile, name, password, code) => {
        const result = await apiFetch<AuthResult>('/auth/signup', {
          method: 'POST', auth: false,
          body: { method: 'mobile', mobile, name, password, code },
        });
        await applySession(set, result);
      },

      loginWithPassword: async (method, identifier, password) => {
        const result = await apiFetch<AuthResult>('/auth/login', {
          method: 'POST', auth: false,
          body: { method, identifier, password },
        });
        await applySession(set, result);
      },

      /**
       * Stage 8 deliverable 6 — the real counterpart to
       * mockLoginTelegram/mockSignupTelegram below, used only inside the
       * Mini App (src/telegram/webapp.ts detects `window.Telegram.WebApp`
       * and calls this with the real, HMAC-signed `initData`). The Stage 7
       * backend's real verification (api/src/auth/telegram-auth.service.ts)
       * already works — this is the first real caller. Login-then-signup-
       * fallback mirrors the existing identifier→otp pattern: /auth/login
       * 404s "no account linked to this Telegram identity" for a
       * first-time Mini App visitor, which is exactly when to sign up.
       */
      loginWithTelegramWebApp: async (initData) => {
        try {
          const result = await apiFetch<AuthResult>('/auth/login', {
            method: 'POST', auth: false,
            body: { method: 'telegram', initData },
          });
          await applySession(set, result);
        } catch (err) {
          if (err instanceof ApiError && err.status === 404) {
            const result = await apiFetch<AuthResult>('/auth/signup', {
              method: 'POST', auth: false,
              body: { method: 'telegram', initData },
            });
            await applySession(set, result);
            return;
          }
          throw err;
        }
      },

      logout: async () => {
        const refreshToken = await getRefreshToken();
        if (refreshToken) {
          // Best-effort server-side revoke — local logout proceeds either way.
          try {
            await apiFetch<void>('/auth/logout', {
              method: 'POST', auth: false, toastOnNetworkError: false,
              body: { refreshToken },
            });
          } catch {
            // ignore — token is cleared locally below regardless
          }
        }
        await clearTokens();
        set({ status: 'guest', user: null });
      },

      resetPassword: async (identifier, code, newPassword) => {
        await apiFetch<void>('/auth/reset-password', {
          method: 'POST', auth: false,
          body: { identifier, code, newPassword },
        });
      },

      deleteAccount: async () => {
        await apiFetch<void>('/me', { method: 'DELETE' });
        await clearTokens();
        set({ status: 'guest', user: null });
      },

      linkAuthMethod: async (type, identifier, code) => {
        const user = await apiFetch<SessionUserDto>('/auth/link', {
          method: 'POST',
          body: { type, identifier, code },
        });
        set({ user });
      },

      unlinkAuthMethod: async (type) => {
        const user = get().user;
        if (!user) return false;
        if (user.authMethods.length <= 1) return false; // at least one must remain linked
        if (type === 'telegram' && !user.authMethods.some((m) => m.type === 'telegram')) return false;
        if (type === 'telegram') {
          // Mock-linked Telegram method — never sent to the real backend
          // (see linkTelegram below), so unlinking is a local-only update.
          set({ user: { ...user, authMethods: user.authMethods.filter((m) => m.type !== type) } });
          return true;
        }
        await apiFetch<{ ok: boolean }>(`/auth/methods/${type}`, { method: 'DELETE' });
        set({ user: { ...user, authMethods: user.authMethods.filter((m) => m.type !== type) } });
        return true;
      },

      completeOnboarding: async (data) => {
        const current = get().user;
        if (current && !getAccessToken()) {
          // Mock-Telegram session — no server-side account, apply locally.
          set({
            user: {
              ...current, onboarded: true, sports: data.sports, city: data.city, bio: data.bio,
              ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl } : {}),
              ...(data.avatarSource !== undefined ? { avatarSource: data.avatarSource } : {}),
            },
          });
          return;
        }
        const user = await apiFetch<SessionUserDto>('/me/onboarding', {
          method: 'PATCH',
          body: data,
        });
        set({ user });
      },

      updateName: (name) => patchMe(set, get, { name }),
      updateAvatar: (avatarSource, avatarUrl) => patchMe(set, get, { avatarSource, avatarUrl }),
      setProfileVisibility: (v) => patchMe(set, get, { profileVisibility: v }),
      setCoachVisibility: (v) => patchMe(set, get, { coachVisibility: v }),
      setChallengePolicy: (v) => patchMe(set, get, { challengePolicy: v }),
      setNotificationPref: (cat, on) => {
        const user = get().user;
        return patchMe(set, get, { notifications: { ...(user?.notifications ?? {}), [cat]: on } });
      },
      setCalendarSystemPref: (cal) => {
        setCalendarSystem(cal); // instant local reflect, independent of the round trip
        return patchMe(set, get, { calendarSystem: cal });
      },
      setUserLocale: (locale) => patchMe(set, get, { locale }),

      /* ---------------------------------------------------------------- */
      /* Telegram — fully mocked, see file header comment.                 */
      /* ---------------------------------------------------------------- */
      mockSignupTelegram: () => {
        const id = newMockUserId();
        const locale = currentLocale().id;
        const user: SessionUser = {
          id, name: MOCK_TELEGRAM_PROFILE.name,
          initials: MOCK_TELEGRAM_PROFILE.initials, tone: MOCK_TELEGRAM_PROFILE.tone,
          avatarSource: 'telegram', avatarUrl: MOCK_TELEGRAM_AVATAR_URL,
          authMethods: [{ type: 'telegram', identifier: MOCK_TELEGRAM_PROFILE.telegramId, verifiedAt: Date.now() }],
          ...baseMockUserDefaults(locale),
        };
        set((s) => ({
          status: 'authed', user,
          accountBook: { ...s.accountBook, [id]: user },
          knownIdentifiers: { ...s.knownIdentifiers, [MOCK_TELEGRAM_PROFILE.telegramId]: id },
        }));
        setCalendarSystem(user.calendarSystem);
      },

      mockLoginTelegram: () => {
        const { knownIdentifiers, accountBook } = get();
        const existingId = knownIdentifiers[MOCK_TELEGRAM_PROFILE.telegramId];
        const existing = existingId ? accountBook[existingId] : undefined;
        if (existing) {
          set({ status: 'authed', user: existing });
          setCalendarSystem(existing.calendarSystem);
          return;
        }
        get().mockSignupTelegram();
      },

      linkTelegram: () => {
        const user = get().user;
        if (!user) return;
        const methods = [
          ...user.authMethods.filter((m) => m.type !== 'telegram'),
          { type: 'telegram' as const, identifier: MOCK_TELEGRAM_PROFILE.telegramId, verifiedAt: Date.now() },
        ];
        let next: SessionUser = { ...user, authMethods: methods };
        if (next.avatarSource === 'initials') {
          // Same one-time-default rule as signup (Telegram doc §4.1) — only
          // applies if the user hasn't already set a custom photo.
          next = { ...next, avatarSource: 'telegram', avatarUrl: MOCK_TELEGRAM_AVATAR_URL };
        }
        set({ user: next });
      },
    }),
    {
      name: 'rally-session',
      version: 2, // Stage 7.5 — bump to discard any pre-real-backend mock session
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        status: s.status, user: s.user, hasSeenLanguageScreen: s.hasSeenLanguageScreen,
        accountBook: s.accountBook, knownIdentifiers: s.knownIdentifiers,
      }),
    }
  )
);

registerAuthFailureHandler(() => {
  useAuthStore.setState({ status: 'guest', user: null });
});

/**
 * Boot reconciliation — Stage 7.5. A persisted `user` is only a "last
 * known" snapshot; the source of truth is the refresh token in
 * expo-secure-store. If one exists, prove it's still valid (rotates it)
 * and refetch /me so the very first frame after boot reflects any change
 * made on another device. A mock-Telegram session has no refresh token
 * (see file header) and is left exactly as persisted. i18n's calendar
 * override is plain runtime module state (src/i18n/index.ts stays a leaf
 * module with no store import) — re-applied here so date rendering is
 * correct from the first frame after boot, same as before this stage.
 */
async function bootstrapSession() {
  const state = useAuthStore.getState();
  if (state.user) {
    setCalendarSystem(state.user.calendarSystem);
    i18n.changeLanguage(state.user.locale);
    applyLocaleDirection((state.user.locale in LOCALES ? state.user.locale : 'en') as LocaleId);
  }

  if (isTelegramWebApp()) {
    // Stage 8 deliverable 6 — inside the Mini App, app/_layout.tsx's
    // loginWithTelegramWebApp call is the sole source of truth on every
    // single open: it re-verifies Telegram's initData and issues a fresh
    // session from scratch every time. Racing that against this pass's own
    // stale-refresh-token reconciliation (below) is a real bug that shipped
    // once: if a refresh token persisted from an earlier Mini App session
    // fails to refresh (e.g. already rotated by a prior open that got torn
    // down mid-flight), this pass's own failure branch sets
    // `status: 'guest'` — and if that resolves AFTER the Telegram login
    // already succeeded, it silently stomps the authed session back to
    // guest, leaving the user stuck on the identifier screen despite a
    // genuinely successful login. Defer entirely to the Mini App flow.
    useAuthStore.setState({ hydrated: true });
    return;
  }

  const hasRefreshToken = await getRefreshToken();
  if (!hasRefreshToken) {
    useAuthStore.setState({ hydrated: true });
    return;
  }

  const accessToken = await refreshSession();
  if (!accessToken) {
    await clearTokens();
    useAuthStore.setState({ status: 'guest', user: null, hydrated: true });
    return;
  }

  try {
    const user = await apiFetch<SessionUserDto>('/me', { toastOnNetworkError: false });
    useAuthStore.setState({ status: 'authed', user, hydrated: true });
    setCalendarSystem(user.calendarSystem);
    i18n.changeLanguage(user.locale);
    applyLocaleDirection((user.locale in LOCALES ? user.locale : 'en') as LocaleId);
  } catch {
    // Refresh succeeded but /me itself failed (e.g. offline right after) —
    // keep the persisted user as a best-effort offline view.
    useAuthStore.setState({ hydrated: true });
  }
}

useAuthStore.persist.onFinishHydration(() => {
  void bootstrapSession();
});
if (useAuthStore.persist.hasHydrated()) {
  void bootstrapSession();
}
