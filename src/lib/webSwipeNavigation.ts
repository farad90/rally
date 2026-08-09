/**
 * Web-only back-navigation gesture — browser-history-backed
 * (`router.back()` / `window.history.forward()`), never a native gesture
 * reimplementation (native gets its own real mechanism: native-stack's own
 * `gestureDirection: 'horizontal'`/system edge-swipe-back, see
 * src/lib/navigationOptions.ts — this file only ever runs on web, see the
 * `Platform.OS !== 'web'` bail below).
 *
 * UX Reset Phase 1 — swipe-LEFT-to-go-back, matching the native model.
 * Edge-restricted by design, not a generic "swipe anywhere" recognizer: a
 * swipe only counts if it STARTS within a thin strip of the leading
 * screen edge (mirrors iOS's own edge-swipe-back convention) — no sport-
 * chip row or image carousel is ever anchored flush against the literal
 * screen edge, so this never competes with one for the gesture, without
 * needing to inspect the DOM for scrollable ancestors. Deliberately
 * DISABLED on the 5 root-tab screens ((tabs)/*) now that those own real
 * horizontal swipe-between-tabs (app/(tabs)/_layout.tsx's material-top-
 * tabs pager) — letting both live on the same screen would mean the same
 * horizontal drag could both switch tabs AND fire router.back().
 *
 * (The prior vertical top-edge drag-down-back path, 2026-08-06, was
 * removed this phase along with drag-down navigation everywhere else in
 * the app — see CLAUDE.md's UX Reset Phase 1 section.)
 *
 * `[data-gesture-lock="true"]` (set via RN Web's `dataSet` prop) is an
 * explicit opt-out for a surface that owns its own horizontal gestures
 * even near the screen edge — used by ImageCropModal's pinch/pan crop
 * frame, which can occupy the full viewport including its edges.
 *
 * RTL-aware: "swipe toward the trailing edge = back" — in LTR that's a
 * left-edge-start, rightward drag; in RTL (fa/ar) it's a right-edge-start,
 * leftward drag. Uses the same `useIsRTL()` every other direction-aware
 * component in this app already reads from, not a hardcoded assumption.
 */
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { useIsRTL } from '@/i18n';

const EDGE_WIDTH = 24;
const HORIZONTAL_DISTANCE_THRESHOLD = 60;
const MAX_VERTICAL_RATIO_FOR_HORIZONTAL = 0.5; // horizontal gesture must dominate vertical

function isRootTabRoute(segments: readonly string[]): boolean {
  return segments[0] === '(tabs)';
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
      reset();

      const horizontalDominant = Math.abs(deltaY) <= Math.abs(deltaX) * MAX_VERTICAL_RATIO_FOR_HORIZONTAL;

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
