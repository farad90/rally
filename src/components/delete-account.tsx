/**
 * Rally delete-account domain file — Phase 2 (Settings & Feature Additions).
 * Warning -> reason -> action -> [confirm] -> done, under
 * app/settings/delete-account/*.tsx. Holds a small, NOT persisted draft
 * store: the chosen reason/action accumulate here across screens, then get
 * submitted together in one submitDeletionFeedback() call (src/store/auth.ts)
 * at the point the user actually commits (action.tsx for deactivate,
 * confirm.tsx for full delete) — mirrors src/components/onboarding.tsx's
 * useOnboardingDraft pattern for the same "accumulate across steps, commit
 * once" shape.
 */
import { create } from 'zustand';

export type DeletionReasonCode = 'not_useful' | 'privacy_concern' | 'found_alternative' | 'other';
export type DeletionAction = 'deactivate' | 'full_delete';

interface DeleteAccountDraft {
  reasonCode: DeletionReasonCode | null;
  reasonText: string;
  action: DeletionAction | null;

  setReasonCode: (v: DeletionReasonCode) => void;
  setReasonText: (v: string) => void;
  setAction: (v: DeletionAction) => void;
  reset: () => void;
}

const EMPTY = {
  reasonCode: null as DeletionReasonCode | null,
  reasonText: '',
  action: null as DeletionAction | null,
};

export const useDeleteAccountDraft = create<DeleteAccountDraft>((set) => ({
  ...EMPTY,
  setReasonCode: (reasonCode) => set({ reasonCode }),
  setReasonText: (reasonText) => set({ reasonText }),
  setAction: (action) => set({ action }),
  reset: () => set({ ...EMPTY }),
}));

export const DELETION_REASON_CODES: DeletionReasonCode[] = [
  'not_useful', 'privacy_concern', 'found_alternative', 'other',
];
