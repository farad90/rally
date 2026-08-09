import { PrismaService } from '../prisma/prisma.service';
import { ProfileVisibilityService } from './profile-visibility.service';

function makeService(prismaOverrides: Record<string, unknown> = {}) {
  const prisma = {
    user: { findUnique: jest.fn() },
    follow: { findFirst: jest.fn().mockResolvedValue(null) },
    competition: { findUnique: jest.fn() },
    ...prismaOverrides,
  } as unknown as PrismaService;
  return { service: new ProfileVisibilityService(prisma), prisma };
}

// Phase 3 (dedicated Match page) — canViewParticipantResult's competitionId
// param became `string | null` so the ad-hoc Friendly Match path (no
// Competition at all) can call it too. This regression suite confirms the
// `null` case behaves identically to the pre-existing "standalone
// competition, no shared community" case for every branch that matters —
// nothing new invented, just an earlier exit to the same outcome.
describe('ProfileVisibilityService.canViewParticipantResult — competitionId: null', () => {
  it('is always true for the participant viewing their own result, regardless of competitionId', async () => {
    const { service, prisma } = makeService();
    const result = await service.canViewParticipantResult(
      'user-1',
      'user-1',
      null,
    );
    expect(result).toBe(true);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('is true for a public-profile participant with no competition to check', async () => {
    const { service } = makeService({
      user: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ profileVisibility: 'public' }),
      },
    });
    const result = await service.canViewParticipantResult(
      'viewer-1',
      'participant-1',
      null,
    );
    expect(result).toBe(true);
  });

  it('is true via an active Follow, even with no competition to fall back on', async () => {
    const { service, prisma } = makeService({
      user: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ profileVisibility: 'private' }),
      },
      follow: { findFirst: jest.fn().mockResolvedValue({ id: 'follow-1' }) },
    });
    const result = await service.canViewParticipantResult(
      'viewer-1',
      'participant-1',
      null,
    );
    expect(result).toBe(true);
    expect(prisma.follow.findFirst).toHaveBeenCalled();
  });

  it('is false for a private profile, no Follow, and competitionId: null — never queries Competition at all', async () => {
    const { service, prisma } = makeService({
      user: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ profileVisibility: 'private' }),
      },
    });
    const result = await service.canViewParticipantResult(
      'viewer-1',
      'participant-1',
      null,
    );
    expect(result).toBe(false);
    expect(prisma.competition.findUnique).not.toHaveBeenCalled();
  });

  it('matches the pre-existing behavior for a real competitionId with no communityId (the branch this mirrors)', async () => {
    const { service } = makeService({
      user: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ profileVisibility: 'private' }),
      },
      competition: {
        findUnique: jest.fn().mockResolvedValue({ communityId: null }),
      },
    });
    const result = await service.canViewParticipantResult(
      'viewer-1',
      'participant-1',
      'standalone-competition-1',
    );
    expect(result).toBe(false);
  });

  it('is false with no viewer at all (anonymous) for a private profile', async () => {
    const { service } = makeService({
      user: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ profileVisibility: 'private' }),
      },
    });
    const result = await service.canViewParticipantResult(
      null,
      'participant-1',
      null,
    );
    expect(result).toBe(false);
  });
});
