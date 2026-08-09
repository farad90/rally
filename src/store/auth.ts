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
  apiFetch, apiUpload, clearTokens, getRefreshToken, refreshSession,
  registerAuthFailureHandler, setTokens,
} from '@/api/client';
import { ApiError } from '@/api/errors';
import { isTelegramWebApp } from '@/telegram/webapp';
import { identifyUser, resetAnalyticsIdentity } from '@/lib/analytics';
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
  hydrated: boolean;

  beginAuthenticating: () => void;

  requestOtp: (method: 'email' | 'mobile', identifier: string, requireExistingAccount?: boolean) => Promise<OtpRequestResult>;
  /** Item 11 — real, early correctness+expiry check called from the OTP-
   *  entry screen itself (does not consume the code — the flow's real
   *  consuming step, e.g. signupEmail/resetPassword, still does that). */
  verifyOtpCode: (method: 'email' | 'mobile', identifier: string, code: string) => Promise<void>;
  signupEmail: (email: string, name: string, password: string, code: string) => Promise<void>;
  signupMobile: (mobile: string, name: string, password: string, code: string) => Promise<void>;
  /** The everyday login path for email/mobile — no OTP involved. */
  loginWithPassword: (method: 'email' | 'mobile', identifier: string, password: string) => Promise<void>;
  /** Stage 8 — real Telegram Mini App login/signup via HMAC-verified
   *  initData. See loginWithTelegramWebApp's implementation comment. */
  loginWithTelegramWebApp: (initData: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (identifier: string, code: string, newPassword: string) => Promise<void>;
  /** Phase 2 — Delete Account Flow. `deleteAccount` (the old immediate
   *  hard-delete-turned-anonymize) is gone: the app now always goes
   *  through the graced request-deletion flow below (or deactivate, for
   *  the reversible/no-grace-period option) — see
   *  app/settings/delete-account/*.tsx. Deactivation revokes sessions
   *  server-side, so this clears the local session too, same as logout. */
  deactivateAccount: () => Promise<void>;
  submitDeletionFeedback: (feedback: {
    reasonCode: 'not_useful' | 'privacy_concern' | 'found_alternative' | 'other';
    reasonText?: string;
    action: 'deactivate' | 'full_delete';
  }) => Promise<void>;
  /** Does NOT log the user out — the account stays active during the grace
   *  period so Settings can show the scheduled date + a cancel option. */
  requestAccountDeletion: (confirmationText: string) => Promise<void>;
  cancelAccountDeletion: () => Promise<void>;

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
  /** Rally UX/Product PRD §9 — unlike updateName/setSocialLinks (routed
   *  through patchMe, which silently swallows failures), this surfaces a
   *  duplicate-username 409 to the caller so Settings can show an inline
   *  error instead of just reverting. Genuine network/validation errors
   *  still propagate as a thrown ApiError, same as unlinkAuthMethod. */
  setUsername: (username: string) => Promise<'ok' | 'taken'>;
  /** Rally UX/Product PRD Phase 4 — Edit Profile's bundled Save action.
   *  Unlike patchMe's other consumers (instant-toggle Settings rows that
   *  silently swallow a failed round trip), this is a real form submit —
   *  errors propagate as a thrown ApiError so the screen can show a real
   *  failure state, same as setUsername/unlinkAuthMethod. */
  updateProfileFields: (fields: {
    name?: string; bio?: string; city?: string;
    sports?: Array<{ sport: SportId; level: number }>;
  }) => Promise<void>;
  updateAvatar: (source: SessionUser['avatarSource'], url: string | null) => Promise<void>;
  /** Real upload (Phase 1) — replaces the old mock avatarSource toggle for
   *  the "pick a photo" path; `updateAvatar` above still covers reverting
   *  to initials/Telegram default. `uri` is a local file URI from
   *  expo-image-picker (already-picked, not re-prompted here). */
  uploadAvatar: (uri: string, mimeType: string, fileName: string) => Promise<void>;
  uploadCoverPhoto: (uri: string, mimeType: string, fileName: string) => Promise<void>;
  setProfileVisibility: (v: Visibility) => Promise<void>;
  setCoachVisibility: (v: Visibility) => Promise<void>;
  setNotificationPref: (cat: NotificationCategory, on: boolean) => Promise<void>;
  setUserLocale: (locale: LocaleId) => Promise<void>;
  updateCoverPhoto: (url: string | null) => Promise<void>;
  setSocialLinks: (links: {
    instagramHandle?: string;
    whatsappNumber?: string;
    telegramUsername?: string;
  }) => Promise<void>;
}

async function applySession(set: (partial: Partial<AuthState>) => void, result: AuthResult) {
  await setTokens(result.tokens);
  set({ status: 'authed', user: result.user });
  setCalendarSystem(result.user.calendarSystem);
  identifyUser(result.user.id);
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
    // calendarSystem is always authoritative from the server (derived from
    // locale server-side — see api's users.service.ts) — reflect it here on
    // every patch, not just locale changes, since this is the one place
    // i18n's module-level override gets synced from the session object.
    setCalendarSystem(updated.calendarSystem);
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
      hydrated: false,

      beginAuthenticating: () => set({ status: 'authenticating' }),

      requestOtp: async (method, identifier, requireExistingAccount) => {
        return apiFetch<OtpRequestResult>('/auth/otp/request', {
          method: 'POST', body: { method, identifier, requireExistingAccount }, auth: false,
        });
      },

      verifyOtpCode: async (method, identifier, code) => {
        await apiFetch<void>('/auth/otp/verify', { method: 'POST', body: { method, identifier, code }, auth: false });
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
        resetAnalyticsIdentity();
      },

      resetPassword: async (identifier, code, newPassword) => {
        await apiFetch<void>('/auth/reset-password', {
          method: 'POST', auth: false,
          body: { identifier, code, newPassword },
        });
      },

      deactivateAccount: async () => {
        await apiFetch<void>('/account/deactivate', { method: 'POST' });
        await clearTokens();
        set({ status: 'guest', user: null });
        resetAnalyticsIdentity();
      },

      submitDeletionFeedback: async (feedback) => {
        await apiFetch<{ ok: boolean }>('/account/deletion/feedback', {
          method: 'POST',
          body: feedback,
        });
      },

      requestAccountDeletion: async (confirmationText) => {
        const user = await apiFetch<SessionUserDto>('/account/request-deletion', {
          method: 'POST',
          body: { confirmationText },
        });
        set({ user });
      },

      cancelAccountDeletion: async () => {
        const user = await apiFetch<SessionUserDto>('/account/cancel-deletion', { method: 'POST' });
        set({ user });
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

      setUsername: async (username) => {
        try {
          const updated = await apiFetch<SessionUserDto>('/me', { method: 'PATCH', body: { username } });
          set({ user: updated });
          return 'ok';
        } catch (err) {
          if (err instanceof ApiError && err.status === 409) return 'taken';
          throw err;
        }
      },

      updateProfileFields: async (fields) => {
        const updated = await apiFetch<SessionUserDto>('/me', { method: 'PATCH', body: fields });
        set({ user: updated });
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
      uploadAvatar: async (uri, mimeType, fileName) => {
        const formData = new FormData();
        // RN's FormData accepts a { uri, name, type } file descriptor here,
        // which the DOM FormData.append type signature doesn't declare.
        formData.append('file', { uri, name: fileName, type: mimeType } as any);
        const updated = await apiUpload<SessionUserDto>('/me/avatar', formData);
        set({ user: updated });
      },
      uploadCoverPhoto: async (uri, mimeType, fileName) => {
        const formData = new FormData();
        formData.append('file', { uri, name: fileName, type: mimeType } as any);
        const updated = await apiUpload<SessionUserDto>('/me/cover-photo', formData);
        set({ user: updated });
      },
      setProfileVisibility: (v) => patchMe(set, get, { profileVisibility: v }),
      setCoachVisibility: (v) => patchMe(set, get, { coachVisibility: v }),
      // setChallengePolicy removed Phase 5 (Follow-Only Social Graph) — its
      // only caller (Settings > Privacy's "connections only" toggle) was
      // removed the same phase; ChallengePolicy stays a single-value
      // ('anyone') read-only field on SessionUser, see src/api/types.ts.
      setNotificationPref: (cat, on) => {
        const user = get().user;
        return patchMe(set, get, { notifications: { ...(user?.notifications ?? {}), [cat]: on } });
      },
      setUserLocale: (locale) => patchMe(set, get, { locale }),
      updateCoverPhoto: (url) => patchMe(set, get, { coverPhotoUrl: url }),
      setSocialLinks: (links) => patchMe(set, get, links),
    }),
    {
      name: 'rally-session',
      version: 3, // Stage 8.6 — bump to discard any lingering mock-Telegram session
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        status: s.status, user: s.user,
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
    identifyUser(user.id);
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
