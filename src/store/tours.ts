/**
 * Onboarding Tour progress store — Phase 3 (Settings & Feature Additions).
 * Follows src/store/social.ts's shape: a small zustand store wrapping the
 * new /tours/* endpoints, no persistence of its own (tour progress is
 * server-synced, unlike src/store/auth.ts's local-only
 * `hasSeenLanguageScreen`) — every app boot re-fetches the caller's real
 * progress from the backend rather than trusting a stale local flag.
 */
import { create } from 'zustand';
import { apiFetch } from '@/api/client';
import { WireTourProgress } from '@/api/types';

export interface TourProgressEntry {
  completedAt: string;
  skipped: boolean;
}

interface TourState {
  progress: Record<string, TourProgressEntry>;
  loaded: boolean;
  fetchProgress: () => Promise<void>;
  completeTour: (tourKey: string) => Promise<void>;
  skipTour: (tourKey: string) => Promise<void>;
}

export const useTourStore = create<TourState>((set) => ({
  progress: {},
  loaded: false,

  fetchProgress: async () => {
    const rows = await apiFetch<WireTourProgress[]>('/tours/progress');
    const progress: Record<string, TourProgressEntry> = {};
    for (const r of rows) progress[r.tourKey] = { completedAt: r.completedAt, skipped: r.skipped };
    set({ progress, loaded: true });
  },

  completeTour: async (tourKey) => {
    const row = await apiFetch<WireTourProgress>(`/tours/${tourKey}/complete`, { method: 'POST' });
    set((s) => ({ progress: { ...s.progress, [row.tourKey]: { completedAt: row.completedAt, skipped: row.skipped } } }));
  },

  skipTour: async (tourKey) => {
    const row = await apiFetch<WireTourProgress>(`/tours/${tourKey}/skip`, { method: 'POST' });
    set((s) => ({ progress: { ...s.progress, [row.tourKey]: { completedAt: row.completedAt, skipped: row.skipped } } }));
  },
}));
