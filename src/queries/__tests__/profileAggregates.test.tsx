import React from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

jest.mock('@/api/client', () => ({ apiFetch: jest.fn() }));

import { apiFetch } from '@/api/client';
import { useActiveCompetitionsQuery, useProfileCommunitiesQuery } from '@/queries/profileAggregates';

function makeWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return ({ children }: { children: React.ReactNode }) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

// Rally UX/Product PRD Phase 4 — Active Ladders/Competitions + Communities.
describe('useActiveCompetitionsQuery', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fetches /users/:id/active-competitions', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce([]);
    const { result } = await renderHook(() => useActiveCompetitionsQuery('user-1'), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(apiFetch).toHaveBeenCalledWith('/users/user-1/active-competitions');
  });

  it('does not fetch when userId is undefined', async () => {
    const { result } = await renderHook(() => useActiveCompetitionsQuery(undefined), { wrapper: makeWrapper() });
    expect(result.current.fetchStatus).toBe('idle');
    expect(apiFetch).not.toHaveBeenCalled();
  });
});

describe('useProfileCommunitiesQuery', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fetches /users/:id/communities', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce([]);
    const { result } = await renderHook(() => useProfileCommunitiesQuery('user-1'), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(apiFetch).toHaveBeenCalledWith('/users/user-1/communities');
  });

  it('does not fetch when userId is undefined', async () => {
    const { result } = await renderHook(() => useProfileCommunitiesQuery(undefined), { wrapper: makeWrapper() });
    expect(result.current.fetchStatus).toBe('idle');
    expect(apiFetch).not.toHaveBeenCalled();
  });
});
