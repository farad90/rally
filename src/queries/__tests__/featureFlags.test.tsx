import React from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

jest.mock('@/api/client', () => ({ apiFetch: jest.fn() }));

import { apiFetch } from '@/api/client';
import { useFeatureFlag, useFeatureFlagsQuery } from '@/queries/featureFlags';

// C4 (Roadmap V2) — mirrors src/queries/__tests__/community.test.tsx's
// gcTime: 0 / retry: false test-client convention (see that file for why).
function makeWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return ({ children }: { children: React.ReactNode }) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useFeatureFlagsQuery', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fetches /feature-flags and returns the resolved map', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ new_onboarding_flow: true, old_dashboard: false });
    const { result } = await renderHook(() => useFeatureFlagsQuery(), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(apiFetch).toHaveBeenCalledWith('/feature-flags');
    expect(result.current.data).toEqual({ new_onboarding_flow: true, old_dashboard: false });
  });
});

describe('useFeatureFlag', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns true for an enabled flag once loaded', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ new_onboarding_flow: true });
    const { result } = await renderHook(() => useFeatureFlag('new_onboarding_flow'), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current).toBe(true));
  });

  it('returns false for a flag that resolved false', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ old_dashboard: false });
    const { result } = await renderHook(() => useFeatureFlag('old_dashboard'), { wrapper: makeWrapper() });

    await waitFor(() => expect(apiFetch).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });

  it('fails closed (false) for a key that never came back from the server', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ some_other_flag: true });
    const { result } = await renderHook(() => useFeatureFlag('never_defined'), { wrapper: makeWrapper() });

    await waitFor(() => expect(apiFetch).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });

  it('fails closed (false) while the request is still in flight', async () => {
    (apiFetch as jest.Mock).mockImplementation(() => new Promise(() => {})); // never resolves
    const { result } = await renderHook(() => useFeatureFlag('new_onboarding_flow'), { wrapper: makeWrapper() });
    expect(result.current).toBe(false);
  });

  it('fails closed (false) if the request errors out', async () => {
    (apiFetch as jest.Mock).mockRejectedValueOnce(new Error('network down'));
    const { result } = await renderHook(() => useFeatureFlag('new_onboarding_flow'), { wrapper: makeWrapper() });

    await waitFor(() => expect(apiFetch).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });
});
