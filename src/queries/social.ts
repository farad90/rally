/**
 * Roadmap V2 B6 — second store migrated from hand-rolled zustand
 * (src/store/social.ts, now removed) to React Query, continuing the
 * one-store-at-a-time approach `community.ts`'s own header comment
 * established (real regression risk in migrating all 4 named stores —
 * chat/competitions/social/community — in one pass). `social.ts` was
 * chosen next as the smallest of the 3 remaining (92 lines).
 *
 * `searchUsers` (src/store/social.ts) was a plain fetch function, not
 * store state, and stays exactly where it is — nothing to migrate.
 *
 * Query key convention: ['profile', userId], ['following'].
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/api/client';
import { queryClient } from '@/lib/queryClient';
import { Follow, Relationship, VisibleProfile } from '@/api/types';

const followingQuery = {
  queryKey: ['following'] as const,
  queryFn: () => apiFetch<Follow[]>('/follows/following'),
};

export function useProfileQuery(userId: string | undefined) {
  return useQuery({
    queryKey: ['profile', userId],
    queryFn: () => apiFetch<VisibleProfile>(`/users/${userId}/profile`),
    enabled: !!userId,
  });
}

export function useFollowingQuery() {
  return useQuery(followingQuery);
}

/**
 * Imperative, outside-a-component read of the same cached query —
 * TourProvider's auto-trigger check needs the following list once, at a
 * point in time it decides (inside a `Promise.all` alongside the tour
 * progress fetch), not reactively subscribed the way `useFollowingQuery`
 * is. `queryClient.fetchQuery` reuses the exact same cache entry/key, so
 * a subsequent `useFollowingQuery()` render (e.g. the profile screen)
 * doesn't re-fetch if this already just populated it.
 */
export function fetchFollowing(): Promise<Follow[]> {
  return queryClient.fetchQuery(followingQuery);
}

export function useFollowMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (targetUserId: string) =>
      apiFetch<Follow>('/follows', {
        method: 'POST',
        body: { followeeType: 'user', followeeId: targetUserId },
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['following'] });
    },
  });
}

export function useUnfollowMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (followId: string) =>
      apiFetch(`/follows/${followId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['following'] });
    },
  });
}

/** Coach doc §5's "Request to train" — same behavior as the removed
 *  store action, see its own doc comment (kept verbatim below). */
export function useRequestCoachingMutation() {
  return useMutation({
    mutationFn: ({
      coachUserId,
      studentUserId,
    }: {
      coachUserId: string;
      studentUserId: string;
    }) =>
      apiFetch<Relationship>('/relationships/coaching', {
        method: 'POST',
        body: { coachUserId, studentUserId },
      }),
  });
}
