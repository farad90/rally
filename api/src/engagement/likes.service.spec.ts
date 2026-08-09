import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EngagementNotifierService } from './engagement-notifier.service';
import { LikesService } from './likes.service';

function makeService() {
  const prisma = {
    activity: { findUnique: jest.fn().mockResolvedValue({ id: 'EVT-1' }) },
    like: {
      count: jest.fn().mockResolvedValue(0),
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({}),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      findMany: jest.fn().mockResolvedValue([]),
    },
  } as unknown as PrismaService;

  const notifier = {
    notifyCardEngagement: jest.fn().mockResolvedValue(undefined),
  } as unknown as EngagementNotifierService;

  return { service: new LikesService(prisma, notifier), prisma, notifier };
}

describe('LikesService.like', () => {
  it('creates a like and fans out a notification on a fresh like', async () => {
    const { service, prisma, notifier } = makeService();
    (prisma.like.count as jest.Mock).mockResolvedValue(1);
    (prisma.like.findUnique as jest.Mock).mockResolvedValue({ id: 'like-1' });

    const result = await service.like('EVT-1', 'user-1');

    expect(prisma.like.create).toHaveBeenCalledWith({
      data: { activityId: 'EVT-1', userId: 'user-1' },
    });
    expect(notifier.notifyCardEngagement).toHaveBeenCalledWith(
      'EVT-1',
      'user-1',
      'notif_like_new',
      expect.objectContaining({ activityId: 'EVT-1' }),
    );
    expect(result).toEqual({ count: 1, likedByMe: true });
  });

  it('is idempotent — a duplicate like (P2002) is swallowed and does not re-notify', async () => {
    const { service, prisma, notifier } = makeService();
    const p2002 = new Prisma.PrismaClientKnownRequestError('duplicate', {
      code: 'P2002',
      clientVersion: 'test',
    });
    (prisma.like.create as jest.Mock).mockRejectedValue(p2002);
    (prisma.like.count as jest.Mock).mockResolvedValue(1);
    (prisma.like.findUnique as jest.Mock).mockResolvedValue({ id: 'like-1' });

    const result = await service.like('EVT-1', 'user-1');

    expect(result).toEqual({ count: 1, likedByMe: true });
    expect(notifier.notifyCardEngagement).not.toHaveBeenCalled();
  });
});

describe('LikesService.unlike', () => {
  it('removes the like and returns the updated summary', async () => {
    const { service, prisma } = makeService();
    (prisma.like.count as jest.Mock).mockResolvedValue(0);
    (prisma.like.findUnique as jest.Mock).mockResolvedValue(null);

    const result = await service.unlike('EVT-1', 'user-1');

    expect(prisma.like.deleteMany).toHaveBeenCalledWith({
      where: { activityId: 'EVT-1', userId: 'user-1' },
    });
    expect(result).toEqual({ count: 0, likedByMe: false });
  });
});

// Player Connection & Game Discovery v1 §14.4 — the likes-list modal.
describe('LikesService.listLikers', () => {
  const row = (id: string, userId: string, createdAt: Date) => ({
    id,
    createdAt,
    user: {
      id: userId,
      name: `User ${userId}`,
      initials: 'UX',
      tone: 'a1',
      avatarUrl: null,
    },
  });

  it('returns a resolved page with no nextBefore when there is no more data', async () => {
    const { service, prisma } = makeService();
    (prisma.like.findMany as jest.Mock).mockResolvedValue([
      row('like-2', 'u2', new Date('2026-01-02T00:00:00Z')),
      row('like-1', 'u1', new Date('2026-01-01T00:00:00Z')),
    ]);

    const page = await service.listLikers('EVT-1', { limit: 30 });

    expect(prisma.like.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { activityId: 'EVT-1' }, take: 31 }),
    );
    expect(page.items).toEqual([
      {
        likeId: 'like-2',
        userId: 'u2',
        name: 'User u2',
        initials: 'UX',
        tone: 'a1',
        avatarUrl: null,
        likedAt: '2026-01-02T00:00:00.000Z',
      },
      {
        likeId: 'like-1',
        userId: 'u1',
        name: 'User u1',
        initials: 'UX',
        tone: 'a1',
        avatarUrl: null,
        likedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    expect(page.nextBefore).toBeNull();
  });

  it('detects more data via the extra +1 row and sets nextBefore to the last returned row', async () => {
    const { service, prisma } = makeService();
    const rows = [
      row('like-3', 'u3', new Date('2026-01-03T00:00:00Z')),
      row('like-2', 'u2', new Date('2026-01-02T00:00:00Z')),
      row('like-1', 'u1', new Date('2026-01-01T00:00:00Z')),
    ];
    (prisma.like.findMany as jest.Mock).mockResolvedValue(rows);

    const page = await service.listLikers('EVT-1', { limit: 2 });

    expect(page.items).toHaveLength(2);
    expect(page.nextBefore).toBe('2026-01-02T00:00:00.000Z');
  });

  it('passes a before cursor through to the createdAt filter', async () => {
    const { service, prisma } = makeService();
    const before = new Date('2026-01-02T00:00:00Z');

    await service.listLikers('EVT-1', { before, limit: 30 });

    expect(prisma.like.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { activityId: 'EVT-1', createdAt: { lt: before } },
      }),
    );
  });
});
