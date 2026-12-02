import { create } from 'zustand';
import {
  bootstrapSession,
  clearTokens,
  getRefreshToken,
  registerAuthFailureHandler,
  setTokens,
} from '../api/client';
import * as authApi from '../api/auth';
import * as usersApi from '../api/users';
import type { NotificationCategory, SessionUser, SportLevel } from '../api/types';
import * as accountApi from '../api/account';
import { queryClient } from '../lib/queryClient';
import { isLocaleId, setLocale, type LocaleId } from '../i18n';

type Status = 'loading' | 'guest' | 'authed';

interface AuthState {
  status: Status;
  user: SessionUser | null;
  init: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<void>;
  signup: (input: {
    email: string;
    username: string;
    name: string;
    password: string;
    code: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  completeOnboarding: (input: {
    sports?: SportLevel[];
    city?: string;
    bio?: string;
    age?: number;
  }) => Promise<void>;
  updateProfile: (input: {
    name?: string;
    username?: string;
    bio?: string;
    city?: string;
    sports?: SportLevel[];
    age?: number;
  }) => Promise<void>;
  /** Persist the chosen UI language to the account (no-op while signed out). */
  saveLocale: (locale: LocaleId) => Promise<void>;
  /* Settings. All of these let errors propagate so the screen can show them. */
  updateSettings: (input: {
    profileVisibility?: 'public' | 'private';
    notifications?: Partial<Record<NotificationCategory, boolean>>;
  }) => Promise<void>;
  /** Deactivates, then signs this browser out (the server revokes all sessions). */
  deactivateAccount: () => Promise<void>;
  requestAccountDeletion: (confirmationText: string) => Promise<void>;
  cancelAccountDeletion: () => Promise<void>;
}

/** The browser's own saved choice wins; only adopt the account's language
 *  on a device that has never picked one. */
function adoptAccountLocale(user: SessionUser) {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem('rally.locale');
  } catch {
    /* ignore */
  }
  if (!saved && isLocaleId(user.locale)) void setLocale(user.locale);
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'loading',
  user: null,

  init: async () => {
    if (!getRefreshToken()) {
      set({ status: 'guest', user: null });
      return;
    }
    const ok = await bootstrapSession();
    if (!ok) {
      clearTokens();
      set({ status: 'guest', user: null });
      return;
    }
    try {
      const user = await usersApi.getMe();
      set({ status: 'authed', user });
      adoptAccountLocale(user);
    } catch {
      clearTokens();
      set({ status: 'guest', user: null });
    }
  },

  login: async (identifier, password) => {
    const result = await authApi.login(identifier, password);
    setTokens(result.tokens);
    // Anything cached while signed out is the anonymous, redacted view.
    queryClient.clear();
    set({ status: 'authed', user: result.user });
    adoptAccountLocale(result.user);
  },

  signup: async (input) => {
    const result = await authApi.signup(input);
    setTokens(result.tokens);
    queryClient.clear();
    set({ status: 'authed', user: result.user });
  },

  logout: async () => {
    const refreshToken = getRefreshToken();
    clearTokens();
    // The next person to sign in on this browser must not see cached data.
    queryClient.clear();
    set({ status: 'guest', user: null });
    if (refreshToken) {
      try {
        await authApi.logout(refreshToken);
      } catch {
        // best-effort — local logout already happened
      }
    }
  },

  refreshUser: async () => {
    const user = await usersApi.getMe();
    set({ user });
  },

  completeOnboarding: async (input) => {
    const user = await usersApi.completeOnboarding(input);
    set({ user });
  },

  updateProfile: async (input) => {
    const user = await usersApi.updateMe(input);
    set({ user });
  },

  saveLocale: async (locale) => {
    if (get().status !== 'authed') return;
    try {
      const user = await usersApi.updateMe({ locale });
      set({ user });
    } catch {
      // best-effort — the local choice already applied
    }
  },

  updateSettings: async (input) => {
    set({ user: await usersApi.updateMe(input) });
  },

  deactivateAccount: async () => {
    await accountApi.deactivateAccount();
    clearTokens();
    queryClient.clear();
    set({ status: 'guest', user: null });
  },

  requestAccountDeletion: async (confirmationText) => {
    set({ user: await accountApi.requestDeletion(confirmationText) });
  },

  cancelAccountDeletion: async () => {
    set({ user: await accountApi.cancelDeletion() });
  },
}));

registerAuthFailureHandler(() => {
  queryClient.clear();
  useAuthStore.setState({ status: 'guest', user: null });
});
