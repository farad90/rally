import { PrismaService } from '../prisma/prisma.service';
import { FollowsService } from './follows.service';

// Spelled out rather than imported, so widening the shared select fails here.
const PUBLIC_FIELDS = {
  id: true,
  name: true,
  username: true,
  initials: true,
  tone: true,
  avatarUrl: true,
};

function makeService() {
  const findMany = jest.fn().mockResolvedValue([]);
  const prisma = { follow: { findMany } } as unknown as PrismaService;
  return { service: new FollowsService(prisma), findMany };
}

describe('FollowsService list endpoints', () => {
  it("listPendingRequests returns only the caller's pending requests, with public requester fields", async () => {
    const { service, findMany } = makeService();

    await service.listPendingRequests('user-1');

    expect(findMany).toHaveBeenCalledWith({
      where: {
        followeeType: 'user',
        followeeUserId: 'user-1',
        status: 'pending',
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        createdAt: true,
        follower: { select: PUBLIC_FIELDS },
      },
    });
  });

  it.each(['user', 'community'] as const)(
    'listFollowers (%s target) selects only public follower fields',
    async (followeeType) => {
      const { service, findMany } = makeService();

      await service.listFollowers(followeeType, 'target-1');

      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: { follower: { select: PUBLIC_FIELDS } },
        }),
      );
    },
  );

  it('listFollowing selects only public fields of the followed user and community', async () => {
    const { service, findMany } = makeService();

    await service.listFollowing('user-1');

    expect(findMany).toHaveBeenCalledWith({
      where: { followerId: 'user-1', status: 'active' },
      include: {
        followeeUser: { select: PUBLIC_FIELDS },
        followeeCommunity: { select: { id: true, name: true } },
      },
    });
  });
});
