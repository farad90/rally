/**
 * Rally onboarding domain file — Stage 6 deliverable 4. Sports -> city ->
 * photo -> bio -> done, shown once after signup regardless of entry
 * method. Holds a small, NOT persisted draft store: onboarding answers
 * accumulate here across the four screens, then get written into the real
 * session in one completeOnboarding() call on the "done" screen. Kept
 * separate from src/store/auth.ts because a half-filled draft has no
 * business living in the persisted session — only a finished one does.
 */
import { create } from 'zustand';
import { SportId } from '@/types/engine';
import { SessionUser } from '@/store/auth';

interface OnboardingDraft {
  sports: Array<{ sport: SportId; level: number }>;
  city: string;
  bio: string;
  avatarUrl: string | null;
  avatarSource: SessionUser['avatarSource'];

  setSports: (v: Array<{ sport: SportId; level: number }>) => void;
  setCity: (v: string) => void;
  setBio: (v: string) => void;
  setAvatar: (source: SessionUser['avatarSource'], url: string | null) => void;
  /** Called once when app/(onboarding)/_layout.tsx mounts, so a Telegram-
   *  sourced avatar shows up already filled in on the photo step. */
  seed: (user: SessionUser | null) => void;
  reset: () => void;
}

const EMPTY = { sports: [] as Array<{ sport: SportId; level: number }>, city: '', bio: '', avatarUrl: null as string | null, avatarSource: 'initials' as SessionUser['avatarSource'] };

export const useOnboardingDraft = create<OnboardingDraft>((set) => ({
  ...EMPTY,
  setSports: (sports) => set({ sports }),
  setCity: (city) => set({ city }),
  setBio: (bio) => set({ bio }),
  setAvatar: (avatarSource, avatarUrl) => set({ avatarSource, avatarUrl }),
  seed: (user) => set({
    ...EMPTY,
    avatarSource: user?.avatarSource ?? 'initials',
    avatarUrl: user?.avatarUrl ?? null,
  }),
  reset: () => set({ ...EMPTY }),
}));

/** 1.0–7.0 in half-steps — shared scale for all three sports in this mock
 *  (v2 doc §7: ratingScale is per-sport data; this build uses one shared
 *  numeric scale, same convention already used by partner-request.tsx). */
export const LEVEL_SCALE = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7];
