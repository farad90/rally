/**
 * Web-only back-navigation gestures — browser-history-backed
 * (`router.back()` / `window.history.forward()`), never a native gesture
 * reimplementation (native iOS/Android get their own real mechanisms:
 * native-stack's own `gestureDirection`/system back-gesture, and the
 * cross-platform `StepHeader`/`SheetHandle` drag-down in
 * src/components/ui.tsx — this file only ever runs on web, see the
 * `Platform.OS !== 'web'` bail below).
 *
 * Two gestures share ONE touchstart/touchend listener pair so a single
 * physical drag can only ever produce ONE outcome — a diagonal touch
 * starting near a top corner could otherwise satisfy both an edge check
 * and a top-strip check and fire two navigation actions for one gesture:
 *
 * 1. Horizontal edge-swipe back/forward (originally Player Connection &
 *    Game Discovery v1 §14.7) — swipe toward the trailing edge starting
 *    from the leading edge = back, the mirror = forward. Edge-restricted
 *    by design, not a generic "swipe anywhere" recognizer: a swipe only
 *    counts if it STARTS within a thin strip of the leading/trailing
 *    screen edge (mirrors iOS's own edge-swipe-back convention) — no
 *    sport-chip row or image carousel is ever anchored flush against the
 *    literal screen edge, so this never competes with one for the
 *    gesture, without needing to inspect the DOM for scrollable
 *    ancestors. Deliberately DISABLED on the 5 root-tab screens
 *    ((tabs)/*) now that those own real horizontal swipe-between-tabs
 *    (app/(tabs)/_layout.tsx's material-top-tabs pager) — letting both
 *    live on the same screen would mean the same horizontal drag could
 *    both switch tabs AND fire router.back()/forward().
 *
 * 2. Vertical top-edge drag-down back (2026-08-06 — supersedes §14.8's
 *    narrower "headless sheets only" scope, see CLAUDE.md's dated
 *    section) — for every "secondary" screen (anything that isn't a root
 *    tab, the pre-auth/shared auth screens, onboarding, or a headless
 *    kiosk render route), a downward drag STARTING within a strip near
 *    the top of the viewport (where TopBar/StepHeader/SheetHandle chrome
 *    lives, never scrollable body content, a form field, a carousel, or
 *    the image-crop modal's pinch/pan surface) triggers `router.back()`.
 *    This is the web-platform equivalent of the same drag-down affordance
 *    `StepHeader`/`SheetHandle` already provide via PanResponder on
 *    native — kept as a separate, coarser, edge-restricted mechanism here
 *    because a global window listener can't rely on those components
 *    having been the actual touch target the way PanResponder can.
 *    `[data-gesture-lock="true"]` (set via RN Web's `dataSet` prop) is an
 *    explicit opt-out for a surface that owns its own vertical gestures
 *    even within the top strip — used by ImageCropModal's pinch/pan crop
 *    frame, which can occupy the full viewport including its top portion.
 *
 * RTL-aware throughout: "swipe toward the trailing edge = back" — in LTR
 * that's a left-edge-start, rightward drag; in RTL (fa/ar) it's a
 * right-edge-start, leftward drag. Uses the same `useIsRTL()` every other
 * direction-aware component in this app already reads from, not a
 * hardcoded assumption. The vertical drag-down gesture has no direction
 * ambiguity (down is down regardless of writing direction).
 */
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { useIsRTL } from '@/i18n';

const EDGE_WIDTH = 24;
const HORIZONTAL_DISTANCE_THRESHOLD = 60;
const MAX_VERTICAL_RATIO_FOR_HORIZONTAL = 0.5; // horizontal gesture must dominate vertical

const TOP_STRIP_HEIGHT = 96; // covers TopBar/StepHeader/SheetHandle chrome on every screen
const VERTICAL_DISTANCE_THRESHOLD = 70;
const MAX_HORIZONTAL_RATIO_FOR_VERTICAL = 0.6; // vertical gesture must dominate horizontal

const EXCLUDED_SECONDARY_SEGMENTS = new Set([
  '(auth)', '(onboarding)', 'identifier', 'otp', 'telegram-connect', 'card-render', 'charter-render',
]);

function isRootTabRoute(segments: readonly string[]): boolean {
  return segments[0] === '(tabs)';
}

/** Eligible for the vertical drag-down-back gesture — every authed-app
 *  screen except the 5 root tabs themselves (mirrors `StepHeader`'s own
 *  `DRAG_BACK_EXCLUDED_SEGMENTS`, src/components/ui.tsx — kept as a
 *  separate small const here rather than a shared import since the two
 *  live in genuinely different gesture systems, native PanResponder vs.
 *  a web window listener). */
function isSecondaryRoute(segments: readonly string[]): boolean {
  const first = segments[0] ?? '';
  return first !== '(tabs)' && !EXCLUDED_SECONDARY_SEGMENTS.has(first);
}

export function useWebGestureNavigation() {
  const router = useRouter();
  const rtl = useIsRTL();
  const segments = useSegments();
  const segmentsRef = useRef<readonly string[]>(segments);
  useEffect(() => {
    segmentsRef.current = segments;
  }, [segments]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    let startX: number | null = null;
    let startY: number | null = null;
    let startEdge: 'leading' | 'trailing' | null = null;
    let startInTopStrip = false;

    const edgeAt = (x: number): 'leading' | 'trailing' | null => {
      const width = window.innerWidth;
      const nearLeft = x < EDGE_WIDTH;
      const nearRight = x > width - EDGE_WIDTH;
      if (!nearLeft && !nearRight) return null;
      const leftIsLeading = !rtl;
      if (nearLeft) return leftIsLeading ? 'leading' : 'trailing';
      return leftIsLeading ? 'trailing' : 'leading';
    };

    const reset = () => {
      startX = startY = null;
      startEdge = null;
      startInTopStrip = false;
    };

    const onTouchStart = (e: TouchEvent) => {
      const target = e.target as Element | null;
      // An explicit opt-out (e.g. ImageCropModal's pinch/pan frame) owns
      // this touch entirely — don't track it as a candidate gesture at all.
      if (target?.closest?.('[data-gesture-lock="true"]')) {
        reset();
        return;
      }
      const t = e.touches[0];
      if (!t) return;
      startX = t.clientX;
      startY = t.clientY;
      startEdge = edgeAt(t.clientX);
      startInTopStrip = t.clientY < TOP_STRIP_HEIGHT;
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (startX == null || startY == null) {
        reset();
        return;
      }
      const t = e.changedTouches[0];
      if (!t) {
        reset();
        return;
      }
      const deltaX = t.clientX - startX;
      const deltaY = t.clientY - startY;
      const edge = startEdge;
      const wasInTopStrip = startInTopStrip;
      reset();

      const horizontalDominant = Math.abs(deltaY) <= Math.abs(deltaX) * MAX_VERTICAL_RATIO_FOR_HORIZONTAL;
      const verticalDominant = Math.abs(deltaX) <= Math.abs(deltaY) * MAX_HORIZONTAL_RATIO_FOR_VERTICAL;

      if (
        edge && horizontalDominant
        && Math.abs(deltaX) >= HORIZONTAL_DISTANCE_THRESHOLD
        && !isRootTabRoute(segmentsRef.current) // the pager owns horizontal swipe there
      ) {
        // Same real-world gesture iOS/Android's own system back-swipe uses:
        // start at the LEADING edge, drag TOWARD the trailing edge = back
        // (in LTR: start left, drag right). The mirror — start at the
        // trailing edge, drag toward leading — is forward.
        const draggedTowardTrailing = rtl ? deltaX < 0 : deltaX > 0;
        if (edge === 'leading' && draggedTowardTrailing) {
          router.back();
        } else if (edge === 'trailing' && !draggedTowardTrailing) {
          window.history.forward();
        }
        return;
      }

      if (
        wasInTopStrip && verticalDominant && deltaY >= VERTICAL_DISTANCE_THRESHOLD
        && isSecondaryRoute(segmentsRef.current)
      ) {
        router.back();
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [router, rtl]);
}
