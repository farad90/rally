/**
 * Roadmap V2 B6 — the rest of this file (profile/following/follow/
 * unfollow/requestCoaching, the `useSocialStore` zustand store) was
 * migrated to React Query in src/queries/social.ts, continuing the
 * one-store-at-a-time approach `community.ts`'s own removal already
 * established. `searchUsers` below was always a plain fetch function,
 * never store state — nothing to migrate, stays exactly where it is.
 */
import { apiFetch } from '@/api/client';
import { UserSearchResult } from '@/api/types';

/**
 * Stage 8 deliverable 6 — resolves deliverable 1's `GET /users/search`
 * gap: the pick-opponent/coach-contact/entries pickers had no real
 * directory to search (APP-BACKEND-WIRED.md finding #2). A plain function,
 * not store state — every caller owns its own query/results as local
 * component state, there's nothing here worth sharing/subscribing to.
 */
export async function searchUsers(
  q: string,
  role?: 'coach',
  opts?: { sport?: string; city?: string; excludeSelf?: boolean },
): Promise<UserSearchResult[]> {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (role) params.set('role', role);
  if (opts?.sport) params.set('sport', opts.sport);
  if (opts?.city) params.set('city', opts.city);
  if (opts?.excludeSelf) params.set('excludeSelf', 'true');
  return apiFetch<UserSearchResult[]>(`/users/search?${params.toString()}`);
}
