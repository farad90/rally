import React from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

jest.mock('@/api/client', () => ({ apiFetch: jest.fn() }));

import { apiFetch } from '@/api/client';
import { usePlayerTraitAggregateQuery, useSubmitPlayerTraitsMutation } from '@/queries/playerTraits';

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

// Rally UX/Product PRD Phase 4 — Player Traits, a genuinely separate
// reputation system from Review, mirroring src/queries/reviews.ts's own
// test shape.
describe('usePlayerTraitAggregateQuery', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fetches /users/:id/player-traits/aggregate', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ totalSubmissions: 0, traits: [] });
    const { result } = await renderHook(() => usePlayerTraitAggregateQuery('user-1'), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(apiFetch).toHaveBeenCalledWith('/users/user-1/player-traits/aggregate');
  });

  it('does not fetch when userId is undefined', async () => {
    const { result } = await renderHook(() => usePlayerTraitAggregateQuery(undefined), { wrapper: makeWrapper() });
    expect(result.current.fetchStatus).toBe('idle');
    expect(apiFetch).not.toHaveBeenCalled();
  });
});

describe('useSubmitPlayerTraitsMutation', () => {
  beforeEach(() => jest.clearAllMocks());

  it('POSTs /player-traits and invalidates the rated user\'s aggregate', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ id: 'trait-1' });
    const client = makeTestClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = await renderHook(() => useSubmitPlayerTraitsMutation(), { wrapper: wrapperFor(client) });
    await result.current.mutateAsync({
      ratedUserId: 'user-2', matchRef: 'EVT-1', matchRefType: 'activity', traits: ['competitive', 'fair_play'],
    });

    expect(apiFetch).toHaveBeenCalledWith('/player-traits', {
      method: 'POST',
      body: { ratedUserId: 'user-2', matchRef: 'EVT-1', matchRefType: 'activity', traits: ['competitive', 'fair_play'] },
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['playerTraitAggregate', 'user-2'] });
  });
});
