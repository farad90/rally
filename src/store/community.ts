/**
 * Rally Community store — Stage 7.5 deliverable 5c. Backs the new
 * Community page (join button + member list) and Explore's Clubs
 * section, both newly real via deliverable 5a's `GET /communities`.
 *
 * Same "no per-target lookup" shape as src/store/social.ts: `GET
 * /communities/:id` doesn't say whether the caller is already a member.
 * The community page cross-references `GET /communities/:id/members`
 * (public, works for any status query) for both the active member list
 * AND the caller's own status (active vs. a still-pending request).
 */
import { create } from 'zustand';
import { apiFetch } from '@/api/client';
import { Community, Membership } from '@/api/types';

interface CommunityState {
  byId: Record<string, Community>;
  activeMembers: Record<string, Membership[]>;
  requestedMembers: Record<string, Membership[]>;
  searchResults: Community[];
  managed: Community[];

  fetchCommunity: (id: string) => Promise<Community>;
  fetchMembers: (id: string) => Promise<void>;
  searchCommunities: (search?: string, sport?: string) => Promise<Community[]>;
  fetchManagedCommunities: () => Promise<Community[]>;
  join: (id: string) => Promise<Membership>;
  leave: (id: string) => Promise<void>;
}

export const useCommunityStore = create<CommunityState>((set) => ({
  byId: {},
  activeMembers: {},
  requestedMembers: {},
  searchResults: [],
  managed: [],

  fetchCommunity: async (id) => {
    const community = await apiFetch<Community>(`/communities/${id}`);
    set((s) => ({ byId: { ...s.byId, [id]: community } }));
    return community;
  },

  fetchMembers: async (id) => {
    const [active, requested] = await Promise.all([
      apiFetch<Membership[]>(`/communities/${id}/members?status=active`),
      apiFetch<Membership[]>(`/communities/${id}/members?status=requested`),
    ]);
    set((s) => ({
      activeMembers: { ...s.activeMembers, [id]: active },
      requestedMembers: { ...s.requestedMembers, [id]: requested },
    }));
  },

  searchCommunities: async (search, sport) => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (sport) params.set('sport', sport);
    const qs = params.toString();
    const results = await apiFetch<Community[]>(`/communities${qs ? `?${qs}` : ''}`);
    set({ searchResults: results });
    return results;
  },

  /** Stage 8.7 — communities where the caller is an active manager, gating the competition-creation entry point. */
  fetchManagedCommunities: async () => {
    const managed = await apiFetch<Community[]>('/me/communities-managed');
    set({ managed });
    return managed;
  },

  join: async (id) => {
    return apiFetch<Membership>(`/communities/${id}/join`, { method: 'POST' });
  },

  leave: async (id) => {
    await apiFetch(`/communities/${id}/membership`, { method: 'DELETE' });
  },
}));
