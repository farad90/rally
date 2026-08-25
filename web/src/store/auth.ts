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
import type { SessionUser, SportLevel } from '../api/types';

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
}

export const useAuthStore = create<AuthState>((set) => ({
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
    } catch {
      clearTokens();
      set({ status: 'guest', user: null });
    }
  },

  login: async (identifier, password) => {
    const result = await authApi.login(identifier, password);
    setTokens(result.tokens);
    set({ status: 'authed', user: result.user });
  },

  signup: async (input) => {
    const result = await authApi.signup(input);
    setTokens(result.tokens);
    set({ status: 'authed', user: result.user });
  },

  logout: async () => {
    const refreshToken = getRefreshToken();
    clearTokens();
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
}));

registerAuthFailureHandler(() => {
  useAuthStore.setState({ status: 'guest', user: null });
});
