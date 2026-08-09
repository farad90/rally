import React from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

jest.mock('@/api/client', () => ({ apiFetch: jest.fn() }));

import { apiFetch } from '@/api/client';
import { useEventDetailQuery, useRsvpMutation } from '@/queries/events';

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

// Rally UX/Product PRD §8 (Phase 3) — the dedicated Event page's own hooks.
describe('useEventDetailQuery', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fetches /events/:id', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ id: 'event-1', title: 'Sunset Padel Night' });
    const { result } = await renderHook(() => useEventDetailQuery('event-1'), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(apiFetch).toHaveBeenCalledWith('/events/event-1');
  });

  it('does not fetch when id is undefined', async () => {
    const { result } = await renderHook(() => useEventDetailQuery(undefined), { wrapper: makeWrapper() });
    expect(result.current.fetchStatus).toBe('idle');
    expect(apiFetch).not.toHaveBeenCalled();
  });
});

describe('useRsvpMutation', () => {
  beforeEach(() => jest.clearAllMocks());

  it('POSTs /events/:id/rsvp and invalidates the event detail query', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ status: 'going' });
    const client = makeTestClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    const { result } = await renderHook(() => useRsvpMutation('event-1'), { wrapper: wrapperFor(client) });
    await result.current.mutateAsync('going');

    expect(apiFetch).toHaveBeenCalledWith('/events/event-1/rsvp', { method: 'POST', body: { status: 'going' } });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['event', 'event-1'] });
  });
});
