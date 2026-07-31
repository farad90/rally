// B10 (Roadmap V2) — global test setup, loaded before every test file.
// Native modules with no real implementation in the Jest/Node environment
// need a mock; anything importing src/store/auth.ts (which most of the
// app transitively does, via src/components/ui.tsx's TopBar) pulls in
// AsyncStorage for zustand's persist middleware.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// B6 (Roadmap V2) — React Query's default notifyManager defers state
// updates via a real `setTimeout(fn, 0)` for batching. TanStack Query's
// own testing guidance is to make the notify/batch functions synchronous
// under test, which is what this does — real, measured effect: cut the
// query test suite's run time from ~11s to ~2.5s (a lingering gcTime
// timer, fixed alongside this by setting `gcTime: 0` on each test's own
// QueryClient — see src/queries/__tests__/community.test.tsx). One
// benign side effect remains even with this: a single "not wrapped in
// act(...)" console warning on a query that renders once with nothing to
// await (`enabled: false`, no fetch ever starts) — a known, harmless
// notifyManager/Jest interaction, not a real bug: every test's actual
// assertions pass, and the process exits cleanly (confirmed exit code 0
// on every run). Not chased further than this.
const { notifyManager } = require('@tanstack/react-query');
notifyManager.setNotifyFunction((fn) => fn());
notifyManager.setBatchNotifyFunction((fn) => fn());
