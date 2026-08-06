import React from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

jest.mock('@/api/client', () => ({ apiFetch: jest.fn() }));

import { apiFetch } from '@/api/client';
import { useReviewAggregateQuery, useCreateReviewMutation } from '@/queries/reviews';

// Player Connection & Game Discovery v1 §11 — same test shape social.test.tsx
// already established for a greenfield query file (mock apiFetch wholesale,
// drive the hook directly).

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

describe('useReviewAggregateQuery', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fetches /users/:id/reviews/aggregate and returns the result', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({
      reviewCount: 3, averageSportsmanship: 4.5, averageCommunication: 4,
      averagePunctuality: 5, averageOverall: 4.3, wouldPlayAgainPercent: 67,
    });
    const { result } = await renderHook(() => useReviewAggregateQuery('u1'), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(apiFetch).toHaveBeenCalledWith('/users/u1/reviews/aggregate');
    expect(result.current.data?.reviewCount).toBe(3);
  });

  it('does not fetch when userId is undefined', async () => {
    const { result } = await renderHook(() => useReviewAggregateQuery(undefined), { wrapper: makeWrapper() });
    expect(result.current.fetchStatus).toBe('idle');
    expect(apiFetch).not.toHaveBeenCalled();
  });
});

describe('useCreateReviewMutation', () => {
  beforeEach(() => jest.clearAllMocks());

  it('POSTs to /reviews with the full rating shape and invalidates that user\'s aggregate', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ id: 'rv1' });
    const client = makeTestClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = await renderHook(() => useCreateReviewMutation(), { wrapper: wrapperFor(client) });
    await result.current.mutateAsync({
      reviewedUserId: 'u2', matchRef: 'fixture-1', matchRefType: 'fixture',
      sportsmanship: 5, communication: 4, punctuality: 5, overall: 5, wouldPlayAgain: true,
    });

    expect(apiFetch).toHaveBeenCalledWith('/reviews', {
      method: 'POST',
      body: {
        reviewedUserId: 'u2', matchRef: 'fixture-1', matchRefType: 'fixture',
        sportsmanship: 5, communication: 4, punctuality: 5, overall: 5, wouldPlayAgain: true,
      },
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['reviewAggregate', 'u2'] });
  });
});
