import { PrismaService } from '../prisma/prisma.service';
import { RealPushNotifier } from './push-notifier';

function makePrisma(opts: {
  tokens: { token: string }[];
  user: { locale: string } | null;
}) {
  return {
    pushToken: { findMany: jest.fn().mockResolvedValue(opts.tokens) },
    user: { findUnique: jest.fn().mockResolvedValue(opts.user) },
  } as unknown as PrismaService;
}

describe('RealPushNotifier', () => {
  const originalFetch = global.fetch;
  let mockFetch: jest.Mock;

  beforeEach(() => {
    mockFetch = jest.fn();
    global.fetch = mockFetch;
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('is a no-op when the user has no registered device tokens', async () => {
    const prisma = makePrisma({ tokens: [], user: { locale: 'en' } });
    const notifier = new RealPushNotifier(prisma);
    await notifier.send('user1', 'notif_challenge_received', {});
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('is a no-op when the user row itself is missing', async () => {
    const prisma = makePrisma({
      tokens: [{ token: 'ExponentPushToken[x]' }],
      user: null,
    });
    const notifier = new RealPushNotifier(prisma);
    await notifier.send('user1', 'notif_challenge_received', {});
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('POSTs a rendered notification for every registered valid Expo push token', async () => {
    const prisma = makePrisma({
      tokens: [
        { token: 'ExponentPushToken[a]' },
        { token: 'ExponentPushToken[b]' },
      ],
      user: { locale: 'en' },
    });
    mockFetch.mockResolvedValue({ ok: true, status: 200 });

    const notifier = new RealPushNotifier(prisma);
    await notifier.send('user1', 'notif_challenge_received', {});

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('https://exp.host/--/api/v2/push/send');
    const body = JSON.parse(init.body);
    expect(body).toHaveLength(2);
    expect(body[0]).toMatchObject({
      to: 'ExponentPushToken[a]',
      title: 'Rally',
    });
  });

  it('filters out registered tokens that are not valid Expo push tokens', async () => {
    const prisma = makePrisma({
      tokens: [{ token: 'garbage-not-a-real-token' }],
      user: { locale: 'en' },
    });

    const notifier = new RealPushNotifier(prisma);
    await notifier.send('user1', 'notif_challenge_received', {});

    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('logs, but does not throw, when Expo returns a non-ok status', async () => {
    const prisma = makePrisma({
      tokens: [{ token: 'ExponentPushToken[a]' }],
      user: { locale: 'en' },
    });
    mockFetch.mockResolvedValue({ ok: false, status: 500 });

    const notifier = new RealPushNotifier(prisma);
    await expect(
      notifier.send('user1', 'notif_challenge_received', {}),
    ).resolves.toBeUndefined();
  });

  it('logs, but does not throw, when fetch itself rejects (network failure)', async () => {
    const prisma = makePrisma({
      tokens: [{ token: 'ExponentPushToken[a]' }],
      user: { locale: 'en' },
    });
    mockFetch.mockRejectedValue(new Error('network down'));

    const notifier = new RealPushNotifier(prisma);
    await expect(
      notifier.send('user1', 'notif_challenge_received', {}),
    ).resolves.toBeUndefined();
  });

  it('chunks more than 100 tokens into multiple requests', async () => {
    const tokens = Array.from({ length: 150 }, (_, i) => ({
      token: `ExponentPushToken[${i}]`,
    }));
    const prisma = makePrisma({ tokens, user: { locale: 'en' } });
    mockFetch.mockResolvedValue({ ok: true, status: 200 });

    const notifier = new RealPushNotifier(prisma);
    await notifier.send('user1', 'notif_challenge_received', {});

    expect(mockFetch).toHaveBeenCalledTimes(2);
    const firstBatch = JSON.parse(mockFetch.mock.calls[0][1].body);
    const secondBatch = JSON.parse(mockFetch.mock.calls[1][1].body);
    expect(firstBatch).toHaveLength(100);
    expect(secondBatch).toHaveLength(50);
  });
});
