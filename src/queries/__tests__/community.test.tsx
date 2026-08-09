import React from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

jest.mock('@/api/client', () => ({ apiFetch: jest.fn() }));

import { apiFetch } from '@/api/client';
import {
  useCommunityQuery, useCommunityMembersQuery, useManagedCommunitiesQuery,
  useCommunitySearchQuery, useJoinCommunityMutation, useLeaveCommunityMutation,
  hasManagedPermission, useSetAdminPermissionsMutation, useRemoveAdminMutation,
} from '@/queries/community';
import { ManagedCommunity } from '@/api/types';

// B6 (Roadmap V2) — first store migrated from hand-rolled zustand to React
// Query. These tests exercise the real query/mutation logic (request shape,
// query keys, cache invalidation) with the network layer mocked, the same
// pattern src/store/__tests__/auth.test.ts already established.

// A fresh QueryClient per test — not the shared app instance, so tests
// never leak cached data into each other. `gcTime: 0` matters beyond
// cache isolation: React Query's default 5-minute garbage-collection
// timer otherwise outlives the test file (RNTL's autoCleanup unmounts
// the component, but the client itself — and its gc `setTimeout` —
// isn't destroyed by that), which is exactly what "Jest did not exit
// one second after the test run has completed" was reporting here; this
// isn't a real leak in the code under test, just this default.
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

describe('useCommunityQuery', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fetches /communities/:id and returns the result', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ id: 'c1', name: 'Downtown Tennis' });
    const { result } = await renderHook(() => useCommunityQuery('c1'), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(apiFetch).toHaveBeenCalledWith('/communities/c1');
    expect(result.current.data).toEqual({ id: 'c1', name: 'Downtown Tennis' });
  });

  it('does not fetch when id is undefined', async () => {
    const { result } = await renderHook(() => useCommunityQuery(undefined), { wrapper: makeWrapper() });
    expect(result.current.fetchStatus).toBe('idle');
    expect(apiFetch).not.toHaveBeenCalled();
  });
});

describe('useCommunityMembersQuery', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fetches active and requested members in parallel and shapes them into one object', async () => {
    (apiFetch as jest.Mock)
      .mockResolvedValueOnce([{ id: 'm1', userId: 'u1' }])
      .mockResolvedValueOnce([{ id: 'm2', userId: 'u2' }]);
    const { result } = await renderHook(() => useCommunityMembersQuery('c1'), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(apiFetch).toHaveBeenCalledWith('/communities/c1/members?status=active');
    expect(apiFetch).toHaveBeenCalledWith('/communities/c1/members?status=requested');
    expect(result.current.data).toEqual({
      active: [{ id: 'm1', userId: 'u1' }],
      requested: [{ id: 'm2', userId: 'u2' }],
    });
  });
});

describe('useManagedCommunitiesQuery', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fetches /me/communities-managed', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce([{ id: 'c1', name: 'Downtown Tennis' }]);
    const { result } = await renderHook(() => useManagedCommunitiesQuery(), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(apiFetch).toHaveBeenCalledWith('/me/communities-managed');
  });
});

describe('useCommunitySearchQuery', () => {
  beforeEach(() => jest.clearAllMocks());

  it('builds the querystring only from provided params', async () => {
    (apiFetch as jest.Mock).mockResolvedValue([]);
    const { result } = await renderHook(() => useCommunitySearchQuery('padel club', 'padel'), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetch).toHaveBeenCalledWith('/communities?search=padel+club&sport=padel');
  });

  it('omits the querystring entirely with no search/sport', async () => {
    (apiFetch as jest.Mock).mockResolvedValue([]);
    const { result } = await renderHook(() => useCommunitySearchQuery(), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiFetch).toHaveBeenCalledWith('/communities');
  });
});

describe('useJoinCommunityMutation / useLeaveCommunityMutation', () => {
  beforeEach(() => jest.clearAllMocks());

  it('join POSTs to /communities/:id/join and invalidates the members query', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ id: 'm1', userId: 'u1', communityId: 'c1' });
    const client = makeTestClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = await renderHook(() => useJoinCommunityMutation('c1'), { wrapper: wrapperFor(client) });
    await result.current.mutateAsync();

    expect(apiFetch).toHaveBeenCalledWith('/communities/c1/join', { method: 'POST' });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['community', 'c1', 'members'] });
  });

  it('leave DELETEs /communities/:id/membership and invalidates the members query', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce(undefined);
    const client = makeTestClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = await renderHook(() => useLeaveCommunityMutation('c1'), { wrapper: wrapperFor(client) });
    await result.current.mutateAsync();

    expect(apiFetch).toHaveBeenCalledWith('/communities/c1/membership', { method: 'DELETE' });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['community', 'c1', 'members'] });
  });
});

// Phase 2 (Community Founder/Admin permissions).
describe('hasManagedPermission', () => {
  const founder: ManagedCommunity = {
    id: 'c1', name: 'Mountain Fox', sports: [], visibility: 'public', joinPolicy: 'open',
    telegramGroupId: null, telegramGroupLanguage: null, createdAt: '2026-01-01',
    myRole: 'founder', myPermissions: ['manage_events'],
  };
  const admin: ManagedCommunity = {
    ...founder, id: 'c2', name: 'Tehran Tennis', myRole: 'admin', myPermissions: ['manage_polls'],
  };

  it('is true if ANY managed community grants the permission', () => {
    expect(hasManagedPermission([founder, admin], 'manage_events')).toBe(true);
    expect(hasManagedPermission([founder, admin], 'manage_polls')).toBe(true);
  });

  it('is false if no managed community grants the permission', () => {
    expect(hasManagedPermission([founder, admin], 'manage_news')).toBe(false);
  });

  it('is false for undefined/empty managed lists', () => {
    expect(hasManagedPermission(undefined, 'manage_events')).toBe(false);
    expect(hasManagedPermission([], 'manage_events')).toBe(false);
  });
});

describe('useSetAdminPermissionsMutation / useRemoveAdminMutation', () => {
  beforeEach(() => jest.clearAllMocks());

  it('PATCHes /communities/:id/members/:userId/permissions and invalidates members + managed', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ id: 'm1', userId: 'u1', role: 'admin' });
    const client = makeTestClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = await renderHook(() => useSetAdminPermissionsMutation('c1'), { wrapper: wrapperFor(client) });
    await result.current.mutateAsync({ userId: 'u1', permissions: ['manage_events', 'manage_polls'] });

    expect(apiFetch).toHaveBeenCalledWith('/communities/c1/members/u1/permissions', {
      method: 'PATCH',
      body: { permissions: ['manage_events', 'manage_polls'] },
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['community', 'c1', 'members'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['communities', 'managed'] });
  });

  it('DELETEs /communities/:id/members/:userId/admin and invalidates members + managed', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ id: 'm1', userId: 'u1', role: 'member' });
    const client = makeTestClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = await renderHook(() => useRemoveAdminMutation('c1'), { wrapper: wrapperFor(client) });
    await result.current.mutateAsync('u1');

    expect(apiFetch).toHaveBeenCalledWith('/communities/c1/members/u1/admin', { method: 'DELETE' });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['community', 'c1', 'members'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['communities', 'managed'] });
  });
});
