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
