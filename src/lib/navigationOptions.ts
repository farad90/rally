/**
 * Instagram-style gesture navigation (2026-08-06) — shared native-stack
 * screen options for every "secondary" (non-root-tab) route, so the
 * drag-down-to-dismiss config lives in ONE place instead of being
 * repeated at each of the ~20 `Stack.Screen` entries in app/_layout.tsx
 * (previously each just repeated `options={{ presentation: 'modal' }}`
 * individually) and in app/settings/_layout.tsx's own nested stack.
 *
 * `gestureDirection`/`gestureEnabled` are iOS-only (native-stack's own
 * docs: "@platform ios") — Android has no equivalent whole-screen native
 * swipe-to-dismiss API exposed here, so this is a free iOS enhancement on
 * top of, not instead of, the cross-platform drag-down gesture built into
 * `StepHeader`/`SheetHandle` (src/components/ui.tsx), which works
 * identically on iOS/Android/web via a plain PanResponder. Setting
 * `gestureDirection: 'vertical'` also auto-configures
 * `fullScreenGestureEnabled`/`animationMatchesGesture`/
 * `animation: 'slide_from_bottom'` (native-stack's own documented
 * defaults for that option), so nothing else needs setting alongside it.
 */
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';

export const SECONDARY_SCREEN_OPTIONS: NativeStackNavigationOptions = {
  presentation: 'modal',
  gestureDirection: 'vertical',
  gestureEnabled: true,
};
