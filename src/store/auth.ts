/**
 * Rally session store — Stage 6. Every function here is a MOCK: no backend
 * exists until Stage 7 (real API) / Stage 8 (real Telegram Bot API). Each
 * mock action is commented `// MOCK` so Stage 7/8 can grep and swap it for
 * a real call without touching any screen (screens only ever call these
 * store actions, never construct a SessionUser by hand).
 *
 * `accountBook`/`knownIdentifiers` simulate "the backend" locally: an
 * identifier (email/mobile/telegram id) maps to a userId, and a userId maps
 * to a full stored user record. This is what lets the CLAUDE.md verification
 * walkthrough demonstrate real login semantics — logging in with a
 * previously-linked identifier restores the same mock account; logging in
 * with a never-seen identifier correctly creates a *different* mock account.
 * Stage 7 deletes this whole local book — a real user table replaces it.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n, { currentLocale, LocaleId, setCalendarSystem } from '@/i18n';
import { SportId } from '@/types/engine';

export type AuthMethodType = 'email' | 'mobile' | 'telegram';
export interface AuthMethod { type: AuthMethodType; identifier: string; verifiedAt: number; }

export type ChallengePolicy = 'anyone' | 'connections';
export type Visibility = 'public' | 'private';
export type NotificationCategory = 'challenges' | 'messages' | 'competitions' | 'community';
export type CalendarSystem = 'gregorian' | 'jalali';

export interface SessionUser {
  id: string;
  name: string; // UGC
  initials: string;
  tone: string;
  locale: LocaleId;
  calendarSystem: CalendarSystem;
  avatarUrl: string | null;
  avatarSource: 'telegram' | 'upload' | 'initials';
  authMethods: AuthMethod[]; // 1-3, none primary
  onboarded: boolean;
  profileVisibility: Visibility; // v2.3 §1.3
  coachVisibility: Visibility; // coach doc §4 — default private
  challengePolicy: ChallengePolicy;
  notifications: Record<NotificationCategory, boolean>;
  sports: Array<{ sport: SportId; level: number }>; // onboarding
  city: string; // UGC, onboarding
  bio: string; // UGC, onboarding — optional
}

export type SessionStatus = 'guest' | 'authenticating' | 'authed';

/* ------------------------------------------------------------------ */
/* Mock Telegram identity — Stage 8 replaces this constant entirely.   */
/* ------------------------------------------------------------------ */
// MOCK — Stage 8: real value comes from Telegram's signed initData payload
// (Mini App) / getMe() (bot), not a hardcoded demo profile.
const MOCK_TELEGRAM_PROFILE = { name: 'Amir Hosseini', initials: 'AH', tone: 'a3', telegramId: 'tg_demo_812' };
// MOCK — Stage 8: real value is the Bot API's getUserProfilePhotos() result,
// downloaded once and stored as Rally's own asset (Telegram doc §4.1 —
// "not hot-linked, since a Telegram photo can change or be removed later").
const MOCK_TELEGRAM_AVATAR_URL = 'mock-asset://telegram-avatar-demo';

const TONES = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'];
function toneFor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h + seed.charCodeAt(i)) % TONES.length;
  return TONES[h];
}
function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || '?';
}
function newUserId(): string {
  return `user_${Date.now()}_${Math.round(Math.random() * 1e4)}`;
}
function defaultNotifications(): Record<NotificationCategory, boolean> {
  return { challenges: true, messages: true, competitions: true, community: true };
}
function baseUserDefaults(locale: LocaleId) {
  return {
    locale,
    calendarSystem: (locale === 'fa' ? 'jalali' : 'gregorian') as CalendarSystem,
    onboarded: false,
    profileVisibility: 'public' as Visibility,
    coachVisibility: 'private' as Visibility, // coach doc §4 default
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
  /** Local mock "backend" — Stage 7 deletes this; a real user table replaces it. */
  accountBook: Record<string, SessionUser>;
  knownIdentifiers: Record<string, string>;

  markLanguageScreenSeen: () => void;
  beginAuthenticating: () => void;

  mockSignupEmail: (email: string, name: string, password: string) => void;
  mockSignupMobile: (mobile: string, name: string) => void;
  mockSignupTelegram: () => void;
  mockLogin: (type: AuthMethodType, identifier: string) => void;
  /** Telegram login never asks the user for an identifier (there's nothing
   *  to type) — this wraps mockLogin() with the fixed mock demo identity so
   *  the UI never needs to know it. */
  mockLoginTelegram: () => void;
  mockLogout: () => void;
  mockResetPassword: (identifier: string, newPassword: string) => void;
  mockDeleteAccount: () => void;

  linkAuthMethod: (type: AuthMethodType, identifier: string) => void;
  /** Same reasoning as mockLoginTelegram — wraps linkAuthMethod(). */
  linkTelegram: () => void;
  /** Returns false (and does nothing) if this would remove the last method. */
  unlinkAuthMethod: (type: AuthMethodType) => boolean;

  completeOnboarding: (data: {
    sports: Array<{ sport: SportId; level: number }>; city: string; bio: string;
    avatarUrl?: string | null; avatarSource?: SessionUser['avatarSource'];
  }) => void;

  updateName: (name: string) => void;
  updateAvatar: (source: SessionUser['avatarSource'], url: string | null) => void;
  setProfileVisibility: (v: Visibility) => void;
  setCoachVisibility: (v: Visibility) => void;
  setChallengePolicy: (v: ChallengePolicy) => void;
  setNotificationPref: (cat: NotificationCategory, on: boolean) => void;
  setCalendarSystemPref: (cal: CalendarSystem) => void;
  setUserLocale: (locale: LocaleId) => void;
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

      mockSignupEmail: (email, name, _password) => {
        // MOCK — replace with real API call in Stage 7:
        // POST /auth/signup { method: 'email', email, name, password }
        const id = newUserId();
        const locale = currentLocale().id;
        const user: SessionUser = {
          id, name, initials: initialsFor(name), tone: toneFor(email),
          avatarSource: 'initials', avatarUrl: null,
          authMethods: [{ type: 'email', identifier: email, verifiedAt: Date.now() }],
          ...baseUserDefaults(locale),
        };
        set((s) => ({
          status: 'authed', user,
          accountBook: { ...s.accountBook, [id]: user },
          knownIdentifiers: { ...s.knownIdentifiers, [email]: id },
        }));
        setCalendarSystem(user.calendarSystem);
      },

      mockSignupMobile: (mobile, name) => {
        // MOCK — replace with real API call in Stage 7:
        // POST /auth/signup { method: 'mobile', mobile, name } (passwordless)
        const id = newUserId();
        const locale = currentLocale().id;
        const user: SessionUser = {
          id, name, initials: initialsFor(name), tone: toneFor(mobile),
          avatarSource: 'initials', avatarUrl: null,
          authMethods: [{ type: 'mobile', identifier: mobile, verifiedAt: Date.now() }],
          ...baseUserDefaults(locale),
        };
        set((s) => ({
          status: 'authed', user,
          accountBook: { ...s.accountBook, [id]: user },
          knownIdentifiers: { ...s.knownIdentifiers, [mobile]: id },
        }));
        setCalendarSystem(user.calendarSystem);
      },

      mockSignupTelegram: () => {
        // MOCK — replace with real Telegram Login in Stage 8: verify the
        // signed initData payload from the Mini App (or bot deep link),
        // fetch the profile via the Bot API, download the profile photo,
        // and store it as Rally's own asset (Telegram doc §4.1).
        const id = newUserId();
        const locale = currentLocale().id;
        const user: SessionUser = {
          id, name: MOCK_TELEGRAM_PROFILE.name,
          initials: MOCK_TELEGRAM_PROFILE.initials, tone: MOCK_TELEGRAM_PROFILE.tone,
          avatarSource: 'telegram', avatarUrl: MOCK_TELEGRAM_AVATAR_URL,
          authMethods: [{ type: 'telegram', identifier: MOCK_TELEGRAM_PROFILE.telegramId, verifiedAt: Date.now() }],
          ...baseUserDefaults(locale),
        };
        set((s) => ({
          status: 'authed', user,
          accountBook: { ...s.accountBook, [id]: user },
          knownIdentifiers: { ...s.knownIdentifiers, [MOCK_TELEGRAM_PROFILE.telegramId]: id },
        }));
        setCalendarSystem(user.calendarSystem);
      },

      mockLogin: (type, identifier) => {
        // MOCK — replace with real API call in Stage 7:
        // POST /auth/login { method, identifier, code }
        const { knownIdentifiers, accountBook } = get();
        const existingId = knownIdentifiers[identifier];
        const existing = existingId ? accountBook[existingId] : undefined;
        if (existing) {
          set({ status: 'authed', user: existing });
          setCalendarSystem(existing.calendarSystem);
          return;
        }
        // No real backend to check against here — an identifier never
        // signed up or linked in this mock session is correctly treated as
        // a brand-new account (see AUTH-DONE.md for why this isn't a bug).
        const id = newUserId();
        const locale = currentLocale().id;
        const name = type === 'telegram' ? MOCK_TELEGRAM_PROFILE.name
          : type === 'email' ? (identifier.split('@')[0] || 'Player')
          : identifier;
        const user: SessionUser = {
          id, name, initials: initialsFor(name), tone: toneFor(identifier),
          avatarSource: type === 'telegram' ? 'telegram' : 'initials',
          avatarUrl: type === 'telegram' ? MOCK_TELEGRAM_AVATAR_URL : null,
          authMethods: [{ type, identifier, verifiedAt: Date.now() }],
          ...baseUserDefaults(locale),
        };
        set((s) => ({
          status: 'authed', user,
          accountBook: { ...s.accountBook, [id]: user },
          knownIdentifiers: { ...s.knownIdentifiers, [identifier]: id },
        }));
        setCalendarSystem(user.calendarSystem);
      },

      mockLoginTelegram: () => get().mockLogin('telegram', MOCK_TELEGRAM_PROFILE.telegramId),

      mockLogout: () => {
        // MOCK — Stage 7 additionally revokes the server-side session/token.
        set({ status: 'guest', user: null });
      },

      mockResetPassword: (_identifier, _newPassword) => {
        // MOCK — replace with real API call in Stage 7:
        // POST /auth/reset-password { identifier, code, newPassword }
        // No password is ever stored client-side here, mock or real.
      },

      mockDeleteAccount: () => {
        // MOCK — replace with real API call in Stage 7: DELETE /me.
        // Mock-only: this just clears the local session and this session's
        // local mock account-book entry, nothing server-side exists yet.
        const user = get().user;
        set((s) => {
          const accountBook = { ...s.accountBook };
          const knownIdentifiers = { ...s.knownIdentifiers };
          if (user) {
            delete accountBook[user.id];
            user.authMethods.forEach((m) => { delete knownIdentifiers[m.identifier]; });
          }
          return { status: 'guest', user: null, accountBook, knownIdentifiers };
        });
      },

      linkAuthMethod: (type, identifier) => {
        // MOCK — replace with real API call in Stage 7:
        // POST /auth/link { type, identifier, code }
        const user = get().user;
        if (!user) return;
        const methods = [...user.authMethods.filter((m) => m.type !== type), { type, identifier, verifiedAt: Date.now() }];
        let next: SessionUser = { ...user, authMethods: methods };
        if (type === 'telegram' && user.avatarSource === 'initials') {
          // MOCK — Stage 8: pull the real Telegram profile photo here too,
          // same one-time-default rule as signup (Telegram doc §4.1) — only
          // applies if the user hasn't already set a custom photo.
          next = { ...next, avatarSource: 'telegram', avatarUrl: MOCK_TELEGRAM_AVATAR_URL };
        }
        set((s) => ({
          user: next,
          accountBook: { ...s.accountBook, [next.id]: next },
          knownIdentifiers: { ...s.knownIdentifiers, [identifier]: next.id },
        }));
      },

      linkTelegram: () => get().linkAuthMethod('telegram', MOCK_TELEGRAM_PROFILE.telegramId),

      unlinkAuthMethod: (type) => {
        // MOCK — replace with real API call in Stage 7: DELETE /auth/methods/:type
        const user = get().user;
        if (!user) return false;
        if (user.authMethods.length <= 1) return false; // at least one must remain linked
        const removed = user.authMethods.find((m) => m.type === type);
        const next = { ...user, authMethods: user.authMethods.filter((m) => m.type !== type) };
        set((s) => {
          const knownIdentifiers = { ...s.knownIdentifiers };
          if (removed) delete knownIdentifiers[removed.identifier];
          return { user: next, accountBook: { ...s.accountBook, [next.id]: next }, knownIdentifiers };
        });
        return true;
      },

      completeOnboarding: (data) => {
        // MOCK — replace with real API call in Stage 7: PATCH /me/onboarding
        const user = get().user;
        if (!user) return;
        const next: SessionUser = {
          ...user, onboarded: true, sports: data.sports, city: data.city, bio: data.bio,
          ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl } : {}),
          ...(data.avatarSource !== undefined ? { avatarSource: data.avatarSource } : {}),
        };
        set((s) => ({ user: next, accountBook: { ...s.accountBook, [next.id]: next } }));
      },

      updateName: (name) => {
        const user = get().user;
        if (!user) return;
        const next = { ...user, name, initials: initialsFor(name) };
        set((s) => ({ user: next, accountBook: { ...s.accountBook, [next.id]: next } }));
      },

      updateAvatar: (avatarSource, avatarUrl) => {
        const user = get().user;
        if (!user) return;
        const next = { ...user, avatarSource, avatarUrl };
        set((s) => ({ user: next, accountBook: { ...s.accountBook, [next.id]: next } }));
      },

      setProfileVisibility: (v) => {
        const user = get().user;
        if (!user) return;
        const next = { ...user, profileVisibility: v };
        set((s) => ({ user: next, accountBook: { ...s.accountBook, [next.id]: next } }));
      },

      setCoachVisibility: (v) => {
        const user = get().user;
        if (!user) return;
        const next = { ...user, coachVisibility: v };
        set((s) => ({ user: next, accountBook: { ...s.accountBook, [next.id]: next } }));
      },

      setChallengePolicy: (v) => {
        const user = get().user;
        if (!user) return;
        const next = { ...user, challengePolicy: v };
        set((s) => ({ user: next, accountBook: { ...s.accountBook, [next.id]: next } }));
      },

      setNotificationPref: (cat, on) => {
        const user = get().user;
        if (!user) return;
        const next = { ...user, notifications: { ...user.notifications, [cat]: on } };
        set((s) => ({ user: next, accountBook: { ...s.accountBook, [next.id]: next } }));
      },

      setCalendarSystemPref: (cal) => {
        const user = get().user;
        if (!user) return;
        const next = { ...user, calendarSystem: cal };
        set((s) => ({ user: next, accountBook: { ...s.accountBook, [next.id]: next } }));
        setCalendarSystem(cal);
      },

      setUserLocale: (locale) => {
        const user = get().user;
        if (!user) return;
        const next = { ...user, locale };
        set((s) => ({ user: next, accountBook: { ...s.accountBook, [next.id]: next } }));
      },
    }),
    {
      name: 'rally-session',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        status: s.status, user: s.user, hasSeenLanguageScreen: s.hasSeenLanguageScreen,
        accountBook: s.accountBook, knownIdentifiers: s.knownIdentifiers,
      }),
    }
  )
);

/**
 * i18n's calendar override and language are plain runtime module state
 * (src/i18n/index.ts stays a leaf module with no store import — see the
 * comment there). Re-apply them here once AsyncStorage rehydration
 * completes, so a restored session's date rendering and language are
 * correct from the very first frame after boot.
 */
useAuthStore.persist.onFinishHydration((state) => {
  if (state.user) {
    setCalendarSystem(state.user.calendarSystem);
    i18n.changeLanguage(state.user.locale);
  }
  useAuthStore.setState({ hydrated: true });
});
if (useAuthStore.persist.hasHydrated()) {
  useAuthStore.setState({ hydrated: true });
}
