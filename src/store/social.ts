/**
 * Rally social graph store — Stage 7.5 deliverable 5b. Backs the other-
 * user profile route (`GET /users/:id/profile`, per v2.3 §1.3's
 * visibility tiers — single-tier as of Phase 5, see CLAUDE.md) and its
 * Follow button. Connect/`requestConnection` removed Phase 5 (Follow-Only
 * Social Graph) — Connection is no longer a creatable feature; `coaching`
 * relationships still exist and are requested via
 * `useSocialStore.requestCoaching` below, unaffected.
 *
 * `GET /users/:id/profile` nor `POST /follows` tell you "am I already
 * following this specific person" directly — there's no per-target lookup
 * endpoint. `fetchFollowing` pulls the caller's own full list once (`GET
 * /follows/following`, implicitly scoped server-side to the caller), and
 * the profile screen cross-references it by `followeeUserId` client-side.
 */
import { create } from 'zustand';
import { apiFetch } from '@/api/client';
import { Follow, Relationship, UserSearchResult, VisibleProfile } from '@/api/types';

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

interface SocialState {
  profiles: Record<string, VisibleProfile>;
  following: Follow[];

  fetchProfile: (userId: string) => Promise<VisibleProfile>;
  fetchFollowing: () => Promise<void>;
  follow: (targetUserId: string) => Promise<Follow>;
  unfollow: (followId: string) => Promise<void>;
  /** Coach doc §5's "Request to train" — caller must be one of the two
   *  parties (coaches recruit too); this app's coach-detail screen always
   *  calls it as the student. Auto-provisions a dm + `training_request`
   *  message server-side (`RelationshipsService.requestCoaching`, Stage 7
   *  Phase 6) — nothing else to wire on this end. */
  requestCoaching: (coachUserId: string, studentUserId: string) => Promise<Relationship>;
}

export const useSocialStore = create<SocialState>((set, get) => ({
  profiles: {},
  following: [],

  fetchProfile: async (userId) => {
    const profile = await apiFetch<VisibleProfile>(`/users/${userId}/profile`);
    set((s) => ({ profiles: { ...s.profiles, [userId]: profile } }));
    return profile;
  },

  fetchFollowing: async () => {
    const following = await apiFetch<Follow[]>('/follows/following');
    set({ following });
  },

  follow: async (targetUserId) => {
    const follow = await apiFetch<Follow>('/follows', {
      method: 'POST',
      body: { followeeType: 'user', followeeId: targetUserId },
    });
    set((s) => ({ following: [...s.following, follow] }));
    return follow;
  },

  unfollow: async (followId) => {
    await apiFetch(`/follows/${followId}`, { method: 'DELETE' });
    set((s) => ({ following: s.following.filter((f) => f.id !== followId) }));
  },

  requestCoaching: async (coachUserId, studentUserId) => {
    return apiFetch<Relationship>('/relationships/coaching', {
      method: 'POST',
      body: { coachUserId, studentUserId },
    });
  },
}));
