import type { NotificationEvent } from '@/api/types';

// B10 (Roadmap V2) — a real, previously-untested store, same "mock the
// network layer, exercise the store's own state-transition logic" pattern
// auth.test.ts already established. Kept for src/store/notifications.ts
// specifically (not migrated to React Query — B12's realtime socket push
// (`receiveNotification`) needs an imperative `set()` a query cache
// doesn't cleanly give you, unlike the plain request/response stores B6
// has been migrating).
jest.mock('@/api/client', () => ({ apiFetch: jest.fn() }));

import { apiFetch } from '@/api/client';
import { useNotificationsStore, unreadCount } from '@/store/notifications';

function makeNotification(overrides: Partial<NotificationEvent> = {}): NotificationEvent {
  return {
    id: 'n1',
    userId: 'u1',
    templateKey: 'notif_challenge_received',
    params: {},
    channels: ['in_app'],
    createdAt: '2026-01-01T00:00:00.000Z',
    readAt: null,
    ...overrides,
  };
}

describe('useNotificationsStore — fetchNotifications', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useNotificationsStore.setState({ items: [], loaded: false });
  });

  it('fetches /me/notifications and marks loaded', async () => {
    const items = [makeNotification()];
    (apiFetch as jest.Mock).mockResolvedValueOnce(items);

    await useNotificationsStore.getState().fetchNotifications();

    expect(apiFetch).toHaveBeenCalledWith('/me/notifications');
    expect(useNotificationsStore.getState().items).toEqual(items);
    expect(useNotificationsStore.getState().loaded).toBe(true);
  });

  it('appends ?unreadOnly=true when requested', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce([]);

    await useNotificationsStore.getState().fetchNotifications(true);

    expect(apiFetch).toHaveBeenCalledWith('/me/notifications?unreadOnly=true');
  });
});

describe('useNotificationsStore — markRead', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useNotificationsStore.setState({
      items: [makeNotification({ id: 'n1' }), makeNotification({ id: 'n2' })],
      loaded: true,
    });
  });

  it('replaces the matching row with the server-returned (now-read) version', async () => {
    const updated = makeNotification({ id: 'n1', readAt: '2026-01-02T00:00:00.000Z' });
    (apiFetch as jest.Mock).mockResolvedValueOnce(updated);

    await useNotificationsStore.getState().markRead('n1');

    expect(apiFetch).toHaveBeenCalledWith('/me/notifications/n1/read', { method: 'POST' });
    const items = useNotificationsStore.getState().items;
    expect(items.find((n) => n.id === 'n1')?.readAt).toBe('2026-01-02T00:00:00.000Z');
    expect(items.find((n) => n.id === 'n2')?.readAt).toBeNull();
  });

  it('leaves state untouched when the server returns null (e.g. not found)', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce(null);
    const before = useNotificationsStore.getState().items;

    await useNotificationsStore.getState().markRead('n1');

    expect(useNotificationsStore.getState().items).toBe(before);
  });
});

describe('useNotificationsStore — receiveNotification', () => {
  beforeEach(() => {
    useNotificationsStore.setState({ items: [], loaded: true });
  });

  it('prepends a genuinely new event', () => {
    const first = makeNotification({ id: 'n1' });
    const second = makeNotification({ id: 'n2' });

    useNotificationsStore.getState().receiveNotification(first);
    useNotificationsStore.getState().receiveNotification(second);

    expect(useNotificationsStore.getState().items.map((n) => n.id)).toEqual(['n2', 'n1']);
  });

  it('de-dupes a push that races with a fetch for the same id, in place rather than duplicating', () => {
    const original = makeNotification({ id: 'n1', readAt: null });
    useNotificationsStore.setState({ items: [original], loaded: true });

    const pushed = makeNotification({ id: 'n1', readAt: '2026-01-02T00:00:00.000Z' });
    useNotificationsStore.getState().receiveNotification(pushed);

    const items = useNotificationsStore.getState().items;
    expect(items).toHaveLength(1);
    expect(items[0].readAt).toBe('2026-01-02T00:00:00.000Z');
  });
});

describe('unreadCount', () => {
  it('counts only items with a null readAt', () => {
    const items = [
      makeNotification({ id: 'n1', readAt: null }),
      makeNotification({ id: 'n2', readAt: '2026-01-01T00:00:00.000Z' }),
      makeNotification({ id: 'n3', readAt: null }),
    ];
    expect(unreadCount(items)).toBe(2);
  });

  it('is zero for an empty list', () => {
    expect(unreadCount([])).toBe(0);
  });
});
