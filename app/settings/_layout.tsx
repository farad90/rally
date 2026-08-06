/**
 * Settings stack — opened as a modal sheet from Me; sub-screens push
 * inside it. Instagram-style gesture navigation (2026-08-06): every
 * sub-screen shares the same SECONDARY_SCREEN_OPTIONS (src/lib/
 * navigationOptions.ts) the root layout's own modal screens use, so
 * stepping deeper into Settings (index -> account -> ...) is a
 * consistent slide-up sheet you can also drag back down on iOS — the
 * cross-platform drag-down affordance itself lives in `StepHeader`
 * (src/components/ui.tsx), used by every one of these screens already,
 * so no per-screen change was needed here beyond this shared options
 * object.
 */
import { Stack } from 'expo-router';
import { SECONDARY_SCREEN_OPTIONS } from '@/lib/navigationOptions';

export default function SettingsLayout() {
  return <Stack screenOptions={{ headerShown: false, ...SECONDARY_SCREEN_OPTIONS }} />;
}
