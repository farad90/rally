import { PrismaService } from '../prisma/prisma.service';
import { CompetitionsService } from './competitions.service';

/**
 * Roadmap V2 follow-up — CompetitionsService's first unit test file
 * (mirrors the precedent B4/B5 already set for standings.service.ts/
 * progression.service.ts, both previously untested too), scoped to just
 * the new `list()` discovery method — the other 5 constructor
 * dependencies are irrelevant to it and passed as empty stand-ins.
 */
function makeService(prismaOverrides: Record<string, unknown> = {}) {
  const prisma = {
    competition: { findMany: jest.fn().mockResolvedValue([]) },
    membership: { findMany: jest.fn().mockResolvedValue([]) },
    ...prismaOverrides,
  } as unknown as PrismaService;
  const service = new CompetitionsService(
    prisma,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  return { service, prisma };
}

describe('CompetitionsService.list', () => {
  it('always includes standalone and public-community competitions for an anonymous caller', async () => {
    const { service, prisma } = makeService();
    await service.list(null);
    expect(prisma.membership.findMany).not.toHaveBeenCalled();
    expect(prisma.competition.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [{ communityId: null }, { community: { visibility: 'public' } }],
        }),
      }),
    );
  });

  it("adds the caller's own active-membership community ids to the visibility OR", async () => {
    const { service, prisma } = makeService({
      membership: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ communityId: 'c1' }, { communityId: 'c2' }]),
      },
    });
    await service.list('user-1');
    expect(prisma.competition.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [
            { communityId: null },
            { community: { visibility: 'public' } },
            { communityId: { in: ['c1', 'c2'] } },
          ],
        }),
      }),
    );
  });

  it('applies q/sportId/communityId as additional filters', async () => {
    const { service, prisma } = makeService();
    await service.list(null, {
      q: 'ladder',
      sportId: 'tennis',
      communityId: 'c9',
    });
    expect(prisma.competition.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          name: { contains: 'ladder', mode: 'insensitive' },
          sportId: 'tennis',
          communityId: 'c9',
        }),
      }),
    );
  });
});
