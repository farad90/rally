/**
 * Rally social graph store — Stage 7.5 deliverable 5b. Backs the new
 * other-user profile route (`GET /users/:id/profile`, per v2.3 §1.3's
 * four visibility tiers) and its Follow/Connect buttons.
 *
 * Neither `GET /users/:id/profile` nor `POST /follows`/`POST
 * /relationships/connections` tell you "am I already following/connected
 * to this specific person" directly — there's no per-target lookup
 * endpoint. `fetchFollowing`/`fetchConnections` pull the caller's own
 * full lists once (`GET /follows/following`, `GET /relationships?
 * type=connection`, both implicitly scoped server-side to the caller —
 * confirmed by reading `relationships.controller.ts`'s `list()`), and the
 * profile screen cross-references them by `followeeUserId`/`partyA·BId`
 * client-side.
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
export async function searchUsers(q: string, role?: 'coach'): Promise<UserSearchResult[]> {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (role) params.set('role', role);
  return apiFetch<UserSearchResult[]>(`/users/search?${params.toString()}`);
}

interface SocialState {
  profiles: Record<string, VisibleProfile>;
  following: Follow[];
  connections: Relationship[];

  fetchProfile: (userId: string) => Promise<VisibleProfile>;
  fetchFollowing: () => Promise<void>;
  fetchConnections: () => Promise<void>;
  follow: (targetUserId: string) => Promise<Follow>;
  unfollow: (followId: string) => Promise<void>;
  requestConnection: (targetUserId: string) => Promise<Relationship>;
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
  connections: [],

  fetchProfile: async (userId) => {
    const profile = await apiFetch<VisibleProfile>(`/users/${userId}/profile`);
    set((s) => ({ profiles: { ...s.profiles, [userId]: profile } }));
    return profile;
  },

  fetchFollowing: async () => {
    const following = await apiFetch<Follow[]>('/follows/following');
    set({ following });
  },

  fetchConnections: async () => {
    const connections = await apiFetch<Relationship[]>('/relationships?type=connection');
    set({ connections });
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

  requestConnection: async (targetUserId) => {
    const relationship = await apiFetch<Relationship>('/relationships/connections', {
      method: 'POST',
      body: { targetUserId },
    });
    set((s) => ({ connections: [...s.connections, relationship] }));
    return relationship;
  },

  requestCoaching: async (coachUserId, studentUserId) => {
    return apiFetch<Relationship>('/relationships/coaching', {
      method: 'POST',
      body: { coachUserId, studentUserId },
    });
  },
}));
