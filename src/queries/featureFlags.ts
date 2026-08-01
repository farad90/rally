/**
 * Roadmap V2 C4 — feature flags, resolved per-user server-side and
 * consumed via React Query (the same infra B6 introduced) rather than a
 * new hand-rolled zustand store — exactly the kind of read-mostly,
 * cacheable data B6's own "why" line named as the target case. A longer
 * `staleTime` than the app's shared default (30s, src/lib/queryClient.ts)
 * is deliberate here: flags change rarely (an admin toggling one in the
 * panel), so refetching this on every screen mount would be pure waste —
 * a screen gating a whole flow behind a flag can still call
 * `queryClient.invalidateQueries({queryKey: FEATURE_FLAGS_QUERY_KEY})`
 * directly if it ever needs an immediate re-check.
 */
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/api/client';
import { FeatureFlags } from '@/api/types';

export const FEATURE_FLAGS_QUERY_KEY = ['feature-flags'] as const;

export function useFeatureFlagsQuery() {
  return useQuery({
    queryKey: FEATURE_FLAGS_QUERY_KEY,
    queryFn: () => apiFetch<FeatureFlags>('/feature-flags'),
    staleTime: 5 * 60_000,
  });
}

/** Convenience for a single flag — `false` while loading/on error, never
 *  throws, since a feature flag gating a screen should fail closed (show
 *  the default/old behavior) rather than break the screen outright. */
export function useFeatureFlag(key: string): boolean {
  const { data } = useFeatureFlagsQuery();
  return data?.[key] ?? false;
}
