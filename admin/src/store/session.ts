import { create } from 'zustand';
import { apiFetch, clearTokens, registerAuthFailureHandler, setTokens } from '../api/client';

export interface AdminIdentity {
  userId: string;
  name: string;
}

interface LoginResponse {
  user: { id: string };
  tokens: { accessToken: string; refreshToken: string };
}

interface AdminMeResponse {
  userId: string;
  name: string;
  isPlatformAdmin: boolean;
}

interface SessionState {
  status: 'checking' | 'guest' | 'authed';
  admin: AdminIdentity | null;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  status: 'guest',
  admin: null,
  error: null,

  login: async (email, password) => {
    set({ error: null });
    try {
      const loginRes = await apiFetch<LoginResponse>('/auth/login', {
        method: 'POST',
        body: { method: 'email', identifier: email, password },
        auth: false,
      });
      setTokens(loginRes.tokens);

      // Confirm this account is actually staff before trusting the session
      // for the admin app — a 403 here means "wrong account," not a silent
      // partial-permission state (Roadmap V2 C1 plan).
      const me = await apiFetch<AdminMeResponse>('/admin/me');
      set({ status: 'authed', admin: { userId: me.userId, name: me.name } });
    } catch (err) {
      clearTokens();
      set({
        status: 'guest',
        admin: null,
        error: err instanceof Error ? err.message : 'Login failed',
      });
      throw err;
    }
  },

  logout: () => {
    clearTokens();
    set({ status: 'guest', admin: null, error: null });
  },
}));

registerAuthFailureHandler(() => {
  useSessionStore.getState().logout();
});
