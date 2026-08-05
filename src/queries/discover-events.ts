/**
 * Roadmap V2 follow-up — the real "browse/discover events" query
 * (GET /events), replacing Explore's hardcoded EVENTS mock. B9 (Roadmap
 * V2) already built real Event creation/RSVP, but never a list/search
 * endpoint — this was Explore's own doc comment's tracked gap.
 */
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/api/client';
import { DiscoverEvent } from '@/api/types';

export function useDiscoverEventsQuery(opts: { q?: string; sportId?: string } = {}) {
  const { q, sportId } = opts;
  return useQuery({
    queryKey: ['events', 'discover', q ?? '', sportId ?? ''],
    queryFn: () => {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (sportId) params.set('sportId', sportId);
      const qs = params.toString();
      return apiFetch<DiscoverEvent[]>(`/events${qs ? `?${qs}` : ''}`);
    },
  });
}
