/**
 * Tour context/host — Phase 3 (Settings & Feature Additions: Onboarding
 * Tour + Help Menu), extended Phase 5 (Follow-Only Social Graph) for a
 * second auto-triggering tour. Mounted exactly once, at the root layout
 * (app/_layout.tsx), same "mount a host once" precedent as ui.tsx's
 * ToastHost. Two jobs:
 *
 * 1. Auto-trigger the first eligible tour, checked in a fixed priority
 *    order (a session realistically only ever matches one):
 *      a. `main_onboarding` (`first_app_open`) — the first time it's
 *         relevant. Per CLAUDE.md's Rule-Zero reasoning: `User.onboarded`
 *         (the ACCOUNT setup wizard — sports/city/bio/photo,
 *         app/(onboarding)/*.tsx) is a different concept from "has this
 *         user seen the app-navigation tour." The precise trigger
 *         condition, matching the executive spec's "first time an
 *         onboarded, authenticated user reaches the Home tab":
 *         `status === 'authed' && user.onboarded === true` (i.e.
 *         app/_layout.tsx's own `showApp` condition) — the routing
 *         gate's default landing screen for a freshly-onboarded session
 *         IS (tabs)/index (Home), so watching for `showApp` becoming
 *         true is equivalent to "reaches the Home tab" without needing a
 *         second, redundant pathname check duplicated here.
 *      b. `follow_system` (`legacy_connection_migrated`) — only for a
 *         user with real evidence of legacy Connection use: fetches
 *         `useSocialStore`'s own following list (the same data the
 *         profile screen already fetches for its Follow button) and
 *         checks for any row carrying `migratedFromRelationshipId` — see
 *         tours.config.ts's `TourAutoTrigger` doc comment for the full
 *         reasoning. A brand-new signup never matches this.
 *    Unlike `hasSeenLanguageScreen` (src/store/auth.ts — local-only, never
 *    synced), every tour's "seen" state is server-synced via GET
 *    /tours/progress (src/store/tours.ts), so a user switching devices
 *    doesn't see a tour twice.
 *
 * 2. Expose `useTour().startTour(tourKey)` for manual re-watching (Settings
 *    > Help & Support's "Watch again" — see app/settings/help.tsx), which
 *    always works regardless of GET /tours/progress state.
 */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/store/auth';
import { useTourStore } from '@/store/tours';
import { useSocialStore } from '@/store/social';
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
  const fetchFollowing = useSocialStore((s) => s.fetchFollowing);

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

    // Priority order: main_onboarding first (a brand-new signup can only
    // ever match this one), follow_system second (Phase 5 — only users
    // with real legacy-Connection evidence). Both fetches run in
    // parallel; only one tour is ever shown per "became ready" transition.
    Promise.all([
      fetchProgress(),
      fetchFollowing().catch(() => {
        // Best-effort — a failed fetch just means follow_system can't
        // auto-trigger this session; main_onboarding is unaffected.
      }),
    ])
      .then(() => {
        const progress = useTourStore.getState().progress;
        const mainTour = TOURS.main_onboarding;
        if (mainTour?.autoTriggerOn === 'first_app_open' && !progress[mainTour.key]) {
          setActiveTourKey(mainTour.key);
          setStepIndex(0);
          return;
        }

        const followTour = TOURS.follow_system;
        const hasLegacyConnection = useSocialStore
          .getState()
          .following.some((f) => Boolean(f.migratedFromRelationshipId));
        if (
          followTour?.autoTriggerOn === 'legacy_connection_migrated' &&
          !progress[followTour.key] &&
          hasLegacyConnection
        ) {
          setActiveTourKey(followTour.key);
          setStepIndex(0);
        }
      })
      .catch(() => {
        // Best-effort — a failed fetch just means no auto-trigger this
        // session; "Watch again" in Settings still works independently.
      });
  }, [status, onboarded, fetchProgress, fetchFollowing]);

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
