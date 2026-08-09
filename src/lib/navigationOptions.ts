/**
 * UX Reset Phase 1 (supersedes the 2026-08-06 "Instagram-style gesture
 * navigation" choice — see CLAUDE.md's dated section for that history) —
 * shared native-stack screen options for every "secondary" (non-root-tab)
 * route, so the config lives in ONE place instead of being repeated at
 * each of the ~30 `Stack.Screen` entries in app/_layout.tsx and in
 * app/settings/_layout.tsx's own nested stack.
 *
 * A new, explicit product decision reversed the prior vertical
 * drag-down-to-dismiss model back to a standard horizontal card push:
 * `<` back button + swipe-LEFT-to-go-back, one step at a time, never
 * drag-down. Dropping `presentation: 'modal'` and setting
 * `gestureDirection: 'horizontal'` (native-stack's own default, made
 * explicit here) gives iOS a REAL native, interactive, velocity-aware,
 * spring-back edge-swipe gesture for free — no custom PanResponder needed
 * there. `gestureEnabled: true` also governs Android's native-stack swipe
 * gesture (react-native-screens ~4.16 supports it there too, verify live).
 */
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';

export const SECONDARY_SCREEN_OPTIONS: NativeStackNavigationOptions = {
  gestureDirection: 'horizontal',
  gestureEnabled: true,
};
