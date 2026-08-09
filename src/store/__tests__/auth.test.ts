import type { AuthResult, SessionUserDto } from '@/api/types';

// The whole @/api/client module is mocked — src/store/auth.ts is the unit
// under test, not the real network/SecureStore layer underneath it (that's
// exercised by the backend's own e2e suite against a real server).
jest.mock('@/api/client', () => ({
  apiFetch: jest.fn(),
  apiUpload: jest.fn(),
  clearTokens: jest.fn().mockResolvedValue(undefined),
  getRefreshToken: jest.fn().mockResolvedValue('refresh-token-abc'),
  refreshSession: jest.fn(),
  registerAuthFailureHandler: jest.fn(),
  setTokens: jest.fn().mockResolvedValue(undefined),
}));

import { apiFetch, clearTokens } from '@/api/client';
import { useAuthStore } from '@/store/auth';

function makeUser(overrides: Partial<SessionUserDto> = {}): SessionUserDto {
  return {
    id: 'u1',
    name: 'Test Player',
    username: 'test_player',
    initials: 'TP',
    tone: 'a1',
    locale: 'en',
    calendarSystem: 'gregorian',
    avatarUrl: null,
    avatarSource: 'initials',
    coverPhotoUrl: null,
    instagramHandle: null,
    whatsappNumber: null,
    telegramUsername: null,
    accountStatus: 'active',
    deactivatedAt: null,
    deletionRequestedAt: null,
    deletionScheduledAt: null,
    authMethods: [],
    onboarded: true,
    profileVisibility: 'public',
    coachVisibility: 'public',
    challengePolicy: 'anyone',
    notifications: {
      challenges: true,
      messages: true,
      competitions: true,
      community: true,
    },
    sports: [],
    city: '',
    bio: '',
    ...overrides,
  };
}

function makeAuthResult(overrides: Partial<SessionUserDto> = {}): AuthResult {
  return {
    user: makeUser(overrides),
    tokens: { accessToken: 'access-abc', refreshToken: 'refresh-abc' },
  };
}

describe('useAuthStore — loginWithPassword', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuthStore.setState({ status: 'guest', user: null });
  });

  it('posts to /auth/login and transitions to authed with the returned user', async () => {
    const result = makeAuthResult({ name: 'Real Player' });
    (apiFetch as jest.Mock).mockResolvedValueOnce(result);

    await useAuthStore.getState().loginWithPassword('email', 'player@example.com', 'secret123');

    expect(apiFetch).toHaveBeenCalledWith('/auth/login', {
      method: 'POST',
      auth: false,
      body: { method: 'email', identifier: 'player@example.com', password: 'secret123' },
    });
    expect(useAuthStore.getState().status).toBe('authed');
    expect(useAuthStore.getState().user?.name).toBe('Real Player');
  });

  it('leaves the store in guest state if the login call rejects', async () => {
    (apiFetch as jest.Mock).mockRejectedValueOnce(new Error('bad credentials'));

    await expect(
      useAuthStore.getState().loginWithPassword('email', 'player@example.com', 'wrong'),
    ).rejects.toThrow('bad credentials');

    expect(useAuthStore.getState().status).toBe('guest');
    expect(useAuthStore.getState().user).toBeNull();
  });
});

describe('useAuthStore — logout', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuthStore.setState({ status: 'authed', user: makeUser() });
  });

  it('clears tokens and resets to guest state even if the server revoke call fails', async () => {
    (apiFetch as jest.Mock).mockRejectedValueOnce(new Error('network down'));

    await useAuthStore.getState().logout();

    expect(clearTokens).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().status).toBe('guest');
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('clears tokens and resets to guest state on a successful server revoke', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce(undefined);

    await useAuthStore.getState().logout();

    expect(clearTokens).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().status).toBe('guest');
    expect(useAuthStore.getState().user).toBeNull();
  });
});
