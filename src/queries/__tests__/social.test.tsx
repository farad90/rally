import React from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// UX Reset Phase 2 — useFollowMutation/useUnfollowMutation's optimistic
// update now reads useAuthStore.getState().user?.id, which transitively
// imports the real src/store/auth.ts — that module calls
// registerAuthFailureHandler() at load time, so the mock needs the full
// shape auth.test.ts's own mock already establishes, not just apiFetch.
jest.mock('@/api/client', () => ({
  apiFetch: jest.fn(),
  apiUpload: jest.fn(),
  clearTokens: jest.fn().mockResolvedValue(undefined),
  getRefreshToken: jest.fn().mockResolvedValue('refresh-token-abc'),
  refreshSession: jest.fn(),
  registerAuthFailureHandler: jest.fn(),
  setTokens: jest.fn().mockResolvedValue(undefined),
}));

import { apiFetch } from '@/api/client';
import { queryClient } from '@/lib/queryClient';
import { useAuthStore } from '@/store/auth';
import {
  useProfileQuery,
  useFollowingQuery,
  fetchFollowing,
  useFollowMutation,
  useUnfollowMutation,
  useRequestCoachingMutation,
  useFollowersOfQuery,
  useFollowingOfQuery,
} from '@/queries/social';

// B6 (Roadmap V2) — second store migrated from hand-rolled zustand to
// React Query, same pattern community.test.tsx already established.

function makeTestClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
}

function wrapperFor(client: QueryClient) {
  return ({ children }: { children: React.ReactNode }) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function makeWrapper() {
  return wrapperFor(makeTestClient());
}

describe('useProfileQuery', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fetches /users/:id/profile and returns the result', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ id: 'u1', tier: 'public', name: 'Ana' });
    const { result } = await renderHook(() => useProfileQuery('u1'), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(apiFetch).toHaveBeenCalledWith('/users/u1/profile');
    expect(result.current.data).toEqual({ id: 'u1', tier: 'public', name: 'Ana' });
  });

  it('does not fetch when userId is undefined', async () => {
    const { result } = await renderHook(() => useProfileQuery(undefined), { wrapper: makeWrapper() });
    expect(result.current.fetchStatus).toBe('idle');
    expect(apiFetch).not.toHaveBeenCalled();
  });
});

describe('useFollowingQuery', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fetches /follows/following', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce([{ id: 'f1', followeeType: 'user', followeeUserId: 'u2' }]);
    const { result } = await renderHook(() => useFollowingQuery(), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(apiFetch).toHaveBeenCalledWith('/follows/following');
  });
});

describe('fetchFollowing', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    queryClient.clear();
  });

  it('imperatively resolves the same /follows/following data, outside a component', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce([{ id: 'f1', followeeType: 'user', followeeUserId: 'u2' }]);
    const result = await fetchFollowing();

    expect(apiFetch).toHaveBeenCalledWith('/follows/following');
    expect(result).toEqual([{ id: 'f1', followeeType: 'user', followeeUserId: 'u2' }]);
  });

  it('reuses the cached result on a second call rather than refetching', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce([{ id: 'f1', followeeType: 'user', followeeUserId: 'u2' }]);
    await fetchFollowing();
    await fetchFollowing();

    expect(apiFetch).toHaveBeenCalledTimes(1);
  });
});

describe('useFollowMutation / useUnfollowMutation', () => {
  beforeEach(() => jest.clearAllMocks());

  it('follow POSTs to /follows and invalidates the following query', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ id: 'f1', followeeType: 'user', followeeUserId: 'u2' });
    const client = makeTestClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = await renderHook(() => useFollowMutation(), { wrapper: wrapperFor(client) });
    await result.current.mutateAsync('u2');

    expect(apiFetch).toHaveBeenCalledWith('/follows', {
      method: 'POST',
      body: { followeeType: 'user', followeeId: 'u2' },
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['following'] });
  });

  it('unfollow DELETEs /follows/:id and invalidates the following query', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce(undefined);
    const client = makeTestClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = await renderHook(() => useUnfollowMutation(), { wrapper: wrapperFor(client) });
    await result.current.mutateAsync('f1');

    expect(apiFetch).toHaveBeenCalledWith('/follows/f1', { method: 'DELETE' });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['following'] });
  });

  // UX Reset Phase 2 (§13/15) — optimistic update + rollback, the real
  // behavior change this phase made (previously both mutations only
  // invalidated onSuccess, so the cache never changed until the full
  // round trip + refetch completed). Each test below also renders
  // useFollowingQuery() alongside the mutation — mirroring how the real
  // app always uses them together (app/profile/[userId].tsx) — since a
  // bare mutation hook gives the ['following'] cache entry zero active
  // observers, and makeTestClient()'s gcTime: 0 (a deliberate, documented
  // fast-teardown choice for every OTHER test in this file, which only
  // ever reads via an observed query) would otherwise garbage-collect the
  // optimistic write before a polling waitFor() ever gets to see it.
  it('follow optimistically adds the target to the following cache before the request resolves', async () => {
    useAuthStore.setState({ status: 'authed', user: { id: 'me1' } as never });
    (apiFetch as jest.Mock).mockResolvedValueOnce([]); // useFollowingQuery's own initial fetch
    let resolveRequest!: (v: unknown) => void;
    (apiFetch as jest.Mock).mockReturnValueOnce(new Promise((resolve) => { resolveRequest = resolve; }));
    const client = makeTestClient();

    const { result } = await renderHook(
      () => ({ query: useFollowingQuery(), mutation: useFollowMutation() }),
      { wrapper: wrapperFor(client) },
    );
    await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
    result.current.mutation.mutate('u2');

    await waitFor(() => {
      const cached = result.current.query.data ?? [];
      expect(cached.some((f) => f.followeeUserId === 'u2' && f.followerId === 'me1')).toBe(true);
    });

    resolveRequest({ id: 'f1', followeeType: 'user', followeeUserId: 'u2' });
    await waitFor(() => expect(result.current.mutation.isSuccess).toBe(true));
  });

  it('follow rolls back the optimistic add if the request fails', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce([]); // useFollowingQuery's own initial fetch
    (apiFetch as jest.Mock).mockRejectedValueOnce(new Error('network'));
    const client = makeTestClient();

    const { result } = await renderHook(
      () => ({ query: useFollowingQuery(), mutation: useFollowMutation() }),
      { wrapper: wrapperFor(client) },
    );
    await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
    await result.current.mutation.mutateAsync('u2').catch(() => {});

    const cached = result.current.query.data ?? [];
    expect(cached.some((f) => f.followeeUserId === 'u2')).toBe(false);
  });

  it('unfollow optimistically removes the row from the following cache before the request resolves', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce([{ id: 'f1', followeeType: 'user', followeeUserId: 'u2' }]);
    let resolveRequest!: (v: unknown) => void;
    (apiFetch as jest.Mock).mockReturnValueOnce(new Promise((resolve) => { resolveRequest = resolve; }));
    const client = makeTestClient();

    const { result } = await renderHook(
      () => ({ query: useFollowingQuery(), mutation: useUnfollowMutation() }),
      { wrapper: wrapperFor(client) },
    );
    await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
    result.current.mutation.mutate('f1');

    await waitFor(() => {
      const cached = result.current.query.data ?? [];
      expect(cached.some((f) => f.id === 'f1')).toBe(false);
    });

    resolveRequest(undefined);
    await waitFor(() => expect(result.current.mutation.isSuccess).toBe(true));
  });
});

// Rally UX/Product PRD Phase 4 — Followers/Following screens' own hooks,
// distinct from useFollowingQuery above (the caller's OWN list).
describe('useFollowersOfQuery', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fetches /follows/followers with an explicit user target', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce([]);
    const { result } = await renderHook(() => useFollowersOfQuery('user-1'), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(apiFetch).toHaveBeenCalledWith('/follows/followers?followeeType=user&followeeId=user-1');
  });

  it('does not fetch when userId is undefined', async () => {
    const { result } = await renderHook(() => useFollowersOfQuery(undefined), { wrapper: makeWrapper() });
    expect(result.current.fetchStatus).toBe('idle');
    expect(apiFetch).not.toHaveBeenCalled();
  });
});

describe('useFollowingOfQuery', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fetches /follows/following with an explicit user target', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce([]);
    const { result } = await renderHook(() => useFollowingOfQuery('user-1'), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(apiFetch).toHaveBeenCalledWith('/follows/following?userId=user-1');
  });

  it('does not fetch when userId is undefined', async () => {
    const { result } = await renderHook(() => useFollowingOfQuery(undefined), { wrapper: makeWrapper() });
    expect(result.current.fetchStatus).toBe('idle');
    expect(apiFetch).not.toHaveBeenCalled();
  });
});

describe('useRequestCoachingMutation', () => {
  beforeEach(() => jest.clearAllMocks());

  it('POSTs to /relationships/coaching with both party ids', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ id: 'r1', type: 'coaching', status: 'requested' });
    const { result } = await renderHook(() => useRequestCoachingMutation(), { wrapper: makeWrapper() });

    await result.current.mutateAsync({ coachUserId: 'coach1', studentUserId: 'student1' });

    expect(apiFetch).toHaveBeenCalledWith('/relationships/coaching', {
      method: 'POST',
      body: { coachUserId: 'coach1', studentUserId: 'student1' },
    });
  });
});
