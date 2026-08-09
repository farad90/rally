/**
 * Rally UX/Product PRD §8 (Phase 3) — the dedicated Event page's own data
 * source. `EventCard` (src/components/feed-cards.tsx) already does its
 * own local-optimistic-state RSVP directly against `POST /events/:id/rsvp`
 * — no shared mutation hook existed for it (confirmed before assuming
 * otherwise), so `useRsvpMutation` here is genuinely new, built for this
 * page's own use (invalidates the cached detail query on success, the
 * React-Query-native equivalent of that same optimistic-update intent),
 * not a retrofit of the feed card's already-working inline pattern.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/api/client';
import { EventDetail } from '@/api/types';

export function useEventDetailQuery(id: string | undefined) {
  return useQuery({
    queryKey: ['event', id],
    queryFn: () => apiFetch<EventDetail>(`/events/${id}`),
    enabled: !!id,
  });
}

export function useRsvpMutation(eventId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (status: 'going' | 'notGoing') =>
      apiFetch(`/events/${eventId}/rsvp`, { method: 'POST', body: { status } }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['event', eventId] });
    },
  });
}
