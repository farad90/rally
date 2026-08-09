import React from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

jest.mock('@/api/client', () => ({ apiFetch: jest.fn() }));

import { apiFetch } from '@/api/client';
import { useMatchDetailQuery, useProfileMatchesQuery } from '@/queries/matches';

function makeWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return ({ children }: { children: React.ReactNode }) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

// Rally UX/Product PRD §8 (Phase 3) — the dedicated Match page's own hook.
describe('useMatchDetailQuery', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fetches /matches/:id', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ id: 'EVT-1', type: 'matchResult' });
    const { result } = await renderHook(() => useMatchDetailQuery('EVT-1'), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(apiFetch).toHaveBeenCalledWith('/matches/EVT-1');
  });

  it('does not fetch when id is undefined', async () => {
    const { result } = await renderHook(() => useMatchDetailQuery(undefined), { wrapper: makeWrapper() });
    expect(result.current.fetchStatus).toBe('idle');
    expect(apiFetch).not.toHaveBeenCalled();
  });
});

// Rally UX/Product PRD Phase 4 — Match History's own hook.
describe('useProfileMatchesQuery', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fetches /users/:id/matches', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ items: [], nextBefore: null });
    const { result } = await renderHook(() => useProfileMatchesQuery('user-1'), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(apiFetch).toHaveBeenCalledWith('/users/user-1/matches');
  });

  it('does not fetch when userId is undefined', async () => {
    const { result } = await renderHook(() => useProfileMatchesQuery(undefined), { wrapper: makeWrapper() });
    expect(result.current.fetchStatus).toBe('idle');
    expect(apiFetch).not.toHaveBeenCalled();
  });
});
