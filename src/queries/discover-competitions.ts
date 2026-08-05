/**
 * Roadmap V2 follow-up — the real "browse/discover competitions" query
 * (GET /competitions), replacing Explore's hardcoded COMPETITIONS mock and
 * powering the Competitions tab's Discover strip (never built before —
 * src/components/competition.tsx's own doc comment flagged the missing
 * backend endpoint since Stage 7.5).
 */
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/api/client';
import { DiscoverCompetition } from '@/api/types';

export function useDiscoverCompetitionsQuery(opts: { q?: string; sportId?: string } = {}) {
  const { q, sportId } = opts;
  return useQuery({
    queryKey: ['competitions', 'discover', q ?? '', sportId ?? ''],
    queryFn: () => {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (sportId) params.set('sportId', sportId);
      const qs = params.toString();
      return apiFetch<DiscoverCompetition[]>(`/competitions${qs ? `?${qs}` : ''}`);
    },
  });
}
