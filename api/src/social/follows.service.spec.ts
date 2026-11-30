import { PrismaService } from '../prisma/prisma.service';
import { FollowsService } from './follows.service';

describe('FollowsService.listPendingRequests', () => {
  it("returns only the caller's pending requests, with public requester fields", async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = { follow: { findMany } } as unknown as PrismaService;

    await new FollowsService(prisma).listPendingRequests('user-1');

    const calls = findMany.mock.calls as Array<
      [{ where: unknown; select: { follower: { select: object } } }]
    >;
    const [args] = calls[0];
    expect(args.where).toEqual({
      followeeType: 'user',
      followeeUserId: 'user-1',
      status: 'pending',
    });
    expect(Object.keys(args.select.follower.select).sort()).toEqual(
      ['avatarUrl', 'id', 'initials', 'name', 'tone', 'username'].sort(),
    );
  });
});
