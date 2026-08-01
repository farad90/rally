import { create } from 'zustand';

export type Page = 'activities' | 'communities' | 'coach-verifications' | 'feature-flags';

interface NavState {
  page: Page;
  setPage: (page: Page) => void;
}

/**
 * Roadmap V2 C1 (Admin Web Panel v1, Phase B/C) — plain state-based nav,
 * not react-router-dom. Deliberately: every 6.x-8.x react-router-dom
 * release currently carries multiple unresolved high-severity advisories
 * (SSR/RSC/data-loader-related — `npm audit` on this package, checked
 * before adding it) that don't apply to how this app would ever use it (no
 * loaders/actions/SSR/RSC, just three static screens), but adding a
 * dependency with open high-severity findings wasn't worth it for what
 * three `useState`-equivalent screens need. No deep-linking to a specific
 * admin screen exists as a result — acceptable for a small internal tool.
 */
export const useNavStore = create<NavState>((set) => ({
  page: 'activities',
  setPage: (page) => set({ page }),
}));
