/**
 * Tour context/host — Phase 3 (Settings & Feature Additions: Onboarding
 * Tour + Help Menu). Mounted exactly once, at the root layout
 * (app/_layout.tsx), same "mount a host once" precedent as ui.tsx's
 * ToastHost. Two jobs:
 *
 * 1. Auto-trigger `main_onboarding` the first time it's relevant. Per
 *    CLAUDE.md's Rule-Zero reasoning: `User.onboarded` (the ACCOUNT setup
 *    wizard — sports/city/bio/photo, app/(onboarding)/*.tsx) is a
 *    different concept from "has this user seen the app-navigation tour."
 *    The precise trigger condition, matching the executive spec's
 *    "first time an onboarded, authenticated user reaches the Home tab":
 *    `status === 'authed' && user.onboarded === true` (i.e. app/_layout.tsx's
 *    own `showApp` condition) — the routing gate's default landing screen
 *    for a freshly-onboarded session IS (tabs)/index (Home), so watching
 *    for `showApp` becoming true is equivalent to "reaches the Home tab"
 *    without needing a second, redundant pathname check duplicated here.
 *    Unlike `hasSeenLanguageScreen` (src/store/auth.ts — local-only, never
 *    synced), this tour's "seen" state is server-synced via GET
 *    /tours/progress (src/store/tours.ts), so a user switching devices
 *    doesn't see the tour twice.
 *
 * 2. Expose `useTour().startTour(tourKey)` for manual re-watching (Settings
 *    > Help & Support's "Watch again" — see app/settings/help.tsx), which
 *    always works regardless of GET /tours/progress state.
 */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/store/auth';
import { useTourStore } from '@/store/tours';
import { TOURS } from './tours.config';
import { TourStepOverlay } from './TourStep';

interface TourContextValue {
  activeTourKey: string | null;
  startTour: (tourKey: string) => void;
}

const TourContext = createContext<TourContextValue | null>(null);

export function useTour(): TourContextValue {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error('useTour must be used within TourProvider');
  return ctx;
}

export function TourProvider({ children }: { children: React.ReactNode }) {
  const [activeTourKey, setActiveTourKey] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);

  const status = useAuthStore((s) => s.status);
  const onboarded = useAuthStore((s) => s.user?.onboarded ?? false);
  const fetchProgress = useTourStore((s) => s.fetchProgress);
  const completeTour = useTourStore((s) => s.completeTour);
  const skipTour = useTourStore((s) => s.skipTour);

  // Guards the auto-trigger check to run at most once per "became ready"
  // transition — re-armed only if the session drops back out of the
  // authed+onboarded state (e.g. logout -> login as someone else).
  const autoCheckDone = useRef(false);

  useEffect(() => {
    const ready = status === 'authed' && onboarded;
    if (!ready) {
      autoCheckDone.current = false;
      return;
    }
    if (autoCheckDone.current) return;
    autoCheckDone.current = true;

    fetchProgress()
      .then(() => {
        const mainTour = TOURS.main_onboarding;
        const seen = useTourStore.getState().progress[mainTour?.key ?? ''];
        if (mainTour && mainTour.autoTriggerOn === 'first_app_open' && !seen) {
          setActiveTourKey(mainTour.key);
          setStepIndex(0);
        }
      })
      .catch(() => {
        // Best-effort — a failed fetch just means no auto-trigger this
        // session; "Watch again" in Settings still works independently.
      });
  }, [status, onboarded, fetchProgress]);

  const startTour = useCallback((tourKey: string) => {
    if (!TOURS[tourKey]) return;
    setActiveTourKey(tourKey);
    setStepIndex(0);
  }, []);

  const tour = activeTourKey ? TOURS[activeTourKey] : null;
  const step = tour ? tour.steps[stepIndex] : null;

  const handleNext = useCallback(() => {
    if (!tour) return;
    if (stepIndex < tour.steps.length - 1) {
      setStepIndex((i) => i + 1);
      return;
    }
    completeTour(tour.key).catch(() => {});
    setActiveTourKey(null);
    setStepIndex(0);
  }, [tour, stepIndex, completeTour]);

  const handleSkip = useCallback(() => {
    if (!tour) return;
    skipTour(tour.key).catch(() => {});
    setActiveTourKey(null);
    setStepIndex(0);
  }, [tour, skipTour]);

  return (
    <TourContext.Provider value={{ activeTourKey, startTour }}>
      {children}
      {tour && step ? (
        <TourStepOverlay
          step={step}
          stepIndex={stepIndex}
          totalSteps={tour.steps.length}
          onNext={handleNext}
          onSkip={handleSkip}
        />
      ) : null}
    </TourContext.Provider>
  );
}
