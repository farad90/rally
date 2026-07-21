/**
 * Ephemeral global toast — Stage 7.5. Not persisted. Used by src/api/
 * client.ts to surface network-level failures (no response from the
 * server at all) distinctly from validation errors, which callers render
 * inline via TextField's existing `error` prop instead.
 */
import { create } from 'zustand';

export type ToastKind = 'error' | 'info';

interface ToastState {
  message: string | null;
  kind: ToastKind;
  show: (message: string, kind?: ToastKind) => void;
  dismiss: () => void;
}

export const useToastStore = create<ToastState>((set) => ({
  message: null,
  kind: 'error',
  show: (message, kind = 'error') => set({ message, kind }),
  dismiss: () => set({ message: null }),
}));
