import React from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

jest.mock('@/api/client', () => ({ apiFetch: jest.fn() }));

import { apiFetch } from '@/api/client';
import { queryClient } from '@/lib/queryClient';
import {
  useProfileQuery,
  useFollowingQuery,
  fetchFollowing,
  useFollowMutation,
  useUnfollowMutation,
  useRequestCoachingMutation,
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
