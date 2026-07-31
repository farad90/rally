// B10 (Roadmap V2) — global test setup, loaded before every test file.
// Native modules with no real implementation in the Jest/Node environment
// need a mock; anything importing src/store/auth.ts (which most of the
// app transitively does, via src/components/ui.tsx's TopBar) pulls in
// AsyncStorage for zustand's persist middleware.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
