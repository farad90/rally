/**
 * Roadmap V2 follow-up — real career stats/achievements for the Me tab
 * (GET /me/stats), replacing profile.tsx's previously-hardcoded STATS/
 * ACHIEVEMENTS constants. Same read-mostly React Query pattern as
 * src/queries/featureFlags.ts.
 */
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/api/client';
import { MyStats } from '@/api/types';

export function useMyStatsQuery() {
  return useQuery({
    queryKey: ['me', 'stats'],
    queryFn: () => apiFetch<MyStats>('/me/stats'),
  });
}
