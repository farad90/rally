/**
 * Rally UX/Product PRD §8 (Phase 3) — the dedicated Match page's own data
 * source. `id` is the matchResult Activity's own id (EVT-XXXX), the same
 * one `MatchResultCard`'s own `data.activityId` already carries — not a
 * raw Fixture id, since it needs to cover both a Fixture-backed result
 * and an ad-hoc Friendly Match through one id space. Privacy is enforced
 * server-side (CompetitionsService.getMatchDetail); a 403/404 here means
 * "show the inaccessible state," not a bug.
 */
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/api/client';
import { ActivityCardData, MatchHistoryPage } from '@/api/types';

export function useMatchDetailQuery(id: string | undefined) {
  return useQuery({
    queryKey: ['match', id],
    queryFn: () => apiFetch<ActivityCardData>(`/matches/${id}`),
    enabled: !!id,
  });
}

/**
 * Rally UX/Product PRD Phase 4 — Match History, GET /users/:id/matches.
 * Tier-gated server-side (ProfilesController); a private (`none` tier)
 * profile's page comes back `{items: [], nextBefore: null}`, never a
 * thrown error, so this hook needs no special-case error handling.
 */
export function useProfileMatchesQuery(userId: string | undefined) {
  return useQuery({
    queryKey: ['profile', userId, 'matches'],
    queryFn: () => apiFetch<MatchHistoryPage>(`/users/${userId}/matches`),
    enabled: !!userId,
  });
}
