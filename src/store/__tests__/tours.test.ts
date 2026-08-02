import type { WireTourProgress } from '@/api/types';

// B10 (Roadmap V2) — same pattern as auth.test.ts/notifications.test.ts:
// mock the network layer, exercise src/store/tours.ts's own
// state-transition logic (the array-to-Record reshaping in particular).
jest.mock('@/api/client', () => ({ apiFetch: jest.fn() }));

import { apiFetch } from '@/api/client';
import { useTourStore } from '@/store/tours';

function makeRow(overrides: Partial<WireTourProgress> = {}): WireTourProgress {
  return { tourKey: 'main_onboarding', completedAt: '2026-01-01T00:00:00.000Z', skipped: false, ...overrides };
}

describe('useTourStore — fetchProgress', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useTourStore.setState({ progress: {}, loaded: false });
  });

  it('reshapes the wire array into a Record keyed by tourKey', async () => {
    const rows = [
      makeRow({ tourKey: 'main_onboarding' }),
      makeRow({ tourKey: 'follow_system', skipped: true }),
    ];
    (apiFetch as jest.Mock).mockResolvedValueOnce(rows);

    await useTourStore.getState().fetchProgress();

    expect(apiFetch).toHaveBeenCalledWith('/tours/progress');
    expect(useTourStore.getState().progress).toEqual({
      main_onboarding: { completedAt: '2026-01-01T00:00:00.000Z', skipped: false },
      follow_system: { completedAt: '2026-01-01T00:00:00.000Z', skipped: true },
    });
    expect(useTourStore.getState().loaded).toBe(true);
  });

  it('results in an empty Record, not a crash, for a caller with no tour history', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce([]);

    await useTourStore.getState().fetchProgress();

    expect(useTourStore.getState().progress).toEqual({});
    expect(useTourStore.getState().loaded).toBe(true);
  });
});

describe('useTourStore — completeTour / skipTour', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useTourStore.setState({ progress: {}, loaded: true });
  });

  it('completeTour POSTs .../complete and merges the result in by tourKey', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce(makeRow({ tourKey: 'main_onboarding' }));

    await useTourStore.getState().completeTour('main_onboarding');

    expect(apiFetch).toHaveBeenCalledWith('/tours/main_onboarding/complete', { method: 'POST' });
    expect(useTourStore.getState().progress.main_onboarding).toEqual({
      completedAt: '2026-01-01T00:00:00.000Z',
      skipped: false,
    });
  });

  it('skipTour POSTs .../skip and merges the result in without clobbering other tours', async () => {
    useTourStore.setState({
      progress: { main_onboarding: { completedAt: '2026-01-01T00:00:00.000Z', skipped: false } },
      loaded: true,
    });
    (apiFetch as jest.Mock).mockResolvedValueOnce(
      makeRow({ tourKey: 'follow_system', skipped: true }),
    );

    await useTourStore.getState().skipTour('follow_system');

    expect(apiFetch).toHaveBeenCalledWith('/tours/follow_system/skip', { method: 'POST' });
    const progress = useTourStore.getState().progress;
    expect(progress.follow_system).toEqual({ completedAt: '2026-01-01T00:00:00.000Z', skipped: true });
    expect(progress.main_onboarding).toEqual({ completedAt: '2026-01-01T00:00:00.000Z', skipped: false });
  });
});
