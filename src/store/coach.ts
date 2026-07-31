/**
 * Coach profile store — B8 (Roadmap V2). Mirrors src/store/tours.ts's
 * shape: a small zustand store wrapping the new /me/coach-profile and
 * /coaches/* endpoints, no persistence of its own — every app session
 * re-fetches the caller's real coach-profile state rather than trusting a
 * stale local flag (same reasoning tours.ts documents for its own store).
 */
import { create } from 'zustand';
import { apiFetch } from '@/api/client';
import { CoachDirectoryEntry, MyCoachProfile } from '@/api/types';

export interface UpdateCoachProfileInput {
  sportsCoached?: Array<{ sport: string; level: number }>;
  experienceYears?: number;
  languages?: string[];
  venues?: string[];
  certificationOnFile?: boolean;
}

interface CoachState {
  myProfile: MyCoachProfile | null;
  loaded: boolean;
  fetchMyProfile: () => Promise<void>;
  activate: () => Promise<void>;
  updateMyProfile: (patch: UpdateCoachProfileInput) => Promise<void>;
}

export const useCoachStore = create<CoachState>((set) => ({
  myProfile: null,
  loaded: false,

  fetchMyProfile: async () => {
    const profile = await apiFetch<MyCoachProfile>('/me/coach-profile');
    set({ myProfile: profile, loaded: true });
  },

  activate: async () => {
    const profile = await apiFetch<MyCoachProfile>('/me/coach-profile/activate', { method: 'POST' });
    set({ myProfile: profile, loaded: true });
  },

  updateMyProfile: async (patch) => {
    const profile = await apiFetch<MyCoachProfile>('/me/coach-profile', { method: 'PATCH', body: patch });
    set({ myProfile: profile, loaded: true });
  },
}));

export async function searchCoaches(params: { q?: string; sport?: string; city?: string }): Promise<CoachDirectoryEntry[]> {
  const search = new URLSearchParams();
  if (params.q) search.set('q', params.q);
  if (params.sport) search.set('sport', params.sport);
  if (params.city) search.set('city', params.city);
  return apiFetch<CoachDirectoryEntry[]>(`/coaches?${search.toString()}`);
}

export async function fetchCoachDetail(userId: string): Promise<CoachDirectoryEntry> {
  return apiFetch<CoachDirectoryEntry>(`/coaches/${userId}`);
}
