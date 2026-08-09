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
import { useAuthStore } from '@/store/auth';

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

/**
 * Rally UX/Product PRD Phase 4 — Followers/Following screens + the
 * Followers/Following count row on both profiles. Distinct from
 * `useFollowingQuery` above (the caller's OWN following list, unchanged) —
 * these two take an explicit target userId and are tier-gated server-side
 * (FollowsController), coming back `[]` for a private ('none' tier)
 * profile rather than throwing.
 */
export function useFollowersOfQuery(userId: string | undefined) {
  return useQuery({
    queryKey: ['followers', userId],
    queryFn: () => apiFetch<Follow[]>(`/follows/followers?followeeType=user&followeeId=${userId}`),
    enabled: !!userId,
  });
}

export function useFollowingOfQuery(userId: string | undefined) {
  return useQuery({
    queryKey: ['following-of', userId],
    queryFn: () => apiFetch<Follow[]>(`/follows/following?userId=${userId}`),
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

/**
 * UX Reset Phase 2 (§13/15) — both mutations below flip the Follow
 * button's state the instant you tap, rather than waiting through the
 * full round trip + refetch (the only difference `onSuccess`-only
 * invalidation made). A failed request — or a private target landing on
 * the real `'pending'` instead of the optimistic `'active'` guess — self-
 * corrects via `onSettled`'s invalidate; same rollback-on-failure
 * contract `ActivityEngagement`'s Like toggle already proves out
 * (src/components/feed-cards.tsx), adapted to React Query's own cache-
 * snapshot idiom since Follow (unlike Like) already lives in a query
 * cache, not local component state.
 */
export function useFollowMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (targetUserId: string) =>
      apiFetch<Follow>('/follows', {
        method: 'POST',
        body: { followeeType: 'user', followeeId: targetUserId },
      }),
    onMutate: async (targetUserId) => {
      // Read the current user BEFORE the await below — an in-flight
      // zustand-persist rehydration can otherwise interleave during the
      // await and this would read a stale/reset value.
      const myId = useAuthStore.getState().user?.id ?? '';
      await client.cancelQueries({ queryKey: ['following'] });
      const previous = client.getQueryData<Follow[]>(['following']);
      const optimistic: Follow = {
        id: `optimistic-${targetUserId}`,
        followerId: myId,
        followeeType: 'user',
        followeeUserId: targetUserId,
        followeeCommunityId: null,
        status: 'active',
        createdAt: new Date().toISOString(),
        migratedFromRelationshipId: null,
      };
      client.setQueryData<Follow[]>(['following'], (old) => [...(old ?? []), optimistic]);
      return { previous };
    },
    onError: (_err, _targetUserId, context) => {
      if (context) client.setQueryData(['following'], context.previous);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['following'] });
    },
  });
}

export function useUnfollowMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (followId: string) =>
      apiFetch(`/follows/${followId}`, { method: 'DELETE' }),
    onMutate: async (followId) => {
      await client.cancelQueries({ queryKey: ['following'] });
      const previous = client.getQueryData<Follow[]>(['following']);
      client.setQueryData<Follow[]>(['following'], (old) => (old ?? []).filter((f) => f.id !== followId));
      return { previous };
    },
    onError: (_err, _followId, context) => {
      if (context) client.setQueryData(['following'], context.previous);
    },
    onSettled: () => {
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
