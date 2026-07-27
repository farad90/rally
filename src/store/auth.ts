/**
 * Rally session store — Stage 8.6. Email/mobile/link/onboarding/settings
 * actions call the real backend (api/) via src/api/client.ts. Telegram
 * signup/login/link are now real too, via the Mini App's HMAC-verified
 * `initData` (api/src/auth/telegram-auth.service.ts) — the same real
 * verification email/mobile already had. There is no client-side mock
 * layer left: `initData` can only be produced by an actual Telegram
 * client, so Telegram auth is only reachable from inside the Mini App
 * webview (`isTelegramWebApp()`); see app/telegram-connect.tsx for the
 * honest "open this in Telegram" state shown everywhere else.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n, { applyLocaleDirection, LOCALES, LocaleId, setCalendarSystem } from '@/i18n';
import {
  apiFetch, clearTokens, getRefreshToken, refreshSession,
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

interface AuthState {
  status: SessionStatus;
  user: SessionUser | null;
  hasSeenLanguageScreen: boolean;
  hydrated: boolean;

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
  /** Settings -> Account -> Link Telegram, inside the Mini App only —
   *  real counterpart to linkAuthMethod for the initData-verified method. */
  linkTelegramWebApp: (initData: string) => Promise<void>;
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
}

async function applySession(set: (partial: Partial<AuthState>) => void, result: AuthResult) {
  await setTokens(result.tokens);
  set({ status: 'authed', user: result.user });
  setCalendarSystem(result.user.calendarSystem);
  // app/_layout.tsx's own effect re-resolves the active screen whenever the
  // active Stack.Protected group changes — no explicit navigation needed here.
}

/** Every profile-field change funnels through PATCH /me — mirrors
 *  UpdateMeDto's bundled shape instead of one setter each. Network
 *  failures are already auto-toasted by apiFetch; a preference toggle
 *  that didn't round-trip just doesn't move, which is correct (no
 *  optimistic update to roll back). */
async function patchMe(
  set: (partial: Partial<AuthState>) => void,
  get: () => AuthState,
  patch: Partial<Omit<SessionUserDto, 'notifications'>> & { notifications?: Partial<Record<NotificationCategory, boolean>> },
): Promise<void> {
  const current = get().user;
  if (!current) return;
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
       * Stage 8 deliverable 6 — used only inside the Mini App
       * (src/telegram/webapp.ts detects `window.Telegram.WebApp` and calls
       * this with the real, HMAC-signed `initData`); app/telegram-connect.tsx
       * calls it for both signup and login (same identity check either way).
       * Login-then-signup-fallback mirrors the existing identifier→otp
       * pattern: /auth/login 404s "no account linked to this Telegram
       * identity" for a first-time Mini App visitor, which is exactly when
       * to sign up.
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

      linkTelegramWebApp: async (initData) => {
        const user = await apiFetch<SessionUserDto>('/auth/link', {
          method: 'POST',
          body: { type: 'telegram', initData },
        });
        set({ user });
      },

      unlinkAuthMethod: async (type) => {
        const user = get().user;
        if (!user) return false;
        if (user.authMethods.length <= 1) return false; // at least one must remain linked
        await apiFetch<{ ok: boolean }>(`/auth/methods/${type}`, { method: 'DELETE' });
        set({ user: { ...user, authMethods: user.authMethods.filter((m) => m.type !== type) } });
        return true;
      },

      completeOnboarding: async (data) => {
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
    }),
    {
      name: 'rally-session',
      version: 3, // Stage 8.6 — bump to discard any lingering mock-Telegram session
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        status: s.status, user: s.user, hasSeenLanguageScreen: s.hasSeenLanguageScreen,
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
 * made on another device. i18n's calendar override is plain runtime module
 * state (src/i18n/index.ts stays a leaf module with no store import) —
 * re-applied here so date rendering is correct from the first frame after
 * boot, same as before this stage.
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
