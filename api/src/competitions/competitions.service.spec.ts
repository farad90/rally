import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SeedingService } from './seeding.service';
import { ActivityService } from '../activity/activity.service';
import { TelegramCharterPosterService } from '../notifications/telegram-charter-poster';
import { BoxRolloverService } from './box-rollover/box-rollover.service';
import { ProfileVisibilityService } from '../social/profile-visibility.service';
import { CommunitiesService } from '../communities/communities.service';
import { CompetitionsService } from './competitions.service';

// Phase 2 (Community Founder/Admin permissions) — this is the fix for a
// real, previously-missing authorization check: create() never verified
// the caller had any standing in `dto.communityId` at all before this
// phase (confirmed via grep across the whole competitions/ directory
// before writing the fix). These tests exercise only that gate, not the
// full creation pipeline (format-rules resolution, seeding, etc.) — every
// case either rejects before reaching that pipeline or only asserts on
// whether the permission check itself fired, tolerating an unrelated
// downstream failure from the deliberately-minimal mocks below.
function makeService(
  sportExists = true,
  prismaOverrides: Record<string, unknown> = {},
) {
  const prisma = {
    sportConfig: {
      findUnique: jest
        .fn()
        .mockResolvedValue(
          sportExists ? { id: 'tennis', entryShapes: {} } : null,
        ),
    },
    competition: {
      create: jest
        .fn()
        .mockRejectedValue(
          new Error('not mocked further — not needed for this test'),
        ),
    },
    ...prismaOverrides,
  } as unknown as PrismaService;

  const seeding = {} as unknown as SeedingService;
  const activity = {
    getCardDataForViewer: jest.fn(),
  } as unknown as ActivityService;
  const charterPoster = {} as unknown as TelegramCharterPosterService;
  const boxRollover = {} as unknown as BoxRolloverService;
  const profileVisibility = {
    canViewParticipantResult: jest.fn().mockResolvedValue(true),
  } as unknown as ProfileVisibilityService;
  const communities = {
    assertPermission: jest.fn().mockResolvedValue(undefined),
  } as unknown as CommunitiesService;

  return {
    service: new CompetitionsService(
      prisma,
      seeding,
      activity,
      charterPoster,
      boxRollover,
      profileVisibility,
      communities,
    ),
    prisma,
    communities,
    activity,
    profileVisibility,
  };
}

const baseDto = {
  sportId: 'tennis',
  name: 'Test Cup',
  formatType: 'ladder',
} as never;

describe('CompetitionsService.create — community permission gate', () => {
  it('rejects when the caller lacks manage_competitions in the target community, before touching the DB', async () => {
    const { service, communities, prisma } = makeService();
    (communities.assertPermission as jest.Mock).mockRejectedValue(
      new ForbiddenException(),
    );

    await expect(
      service.create('user-1', { ...baseDto, communityId: 'community-1' }),
    ).rejects.toThrow(ForbiddenException);
    expect(communities.assertPermission).toHaveBeenCalledWith(
      'community-1',
      'user-1',
      'manage_competitions',
    );
    expect(prisma.competition.create).not.toHaveBeenCalled();
  });

  it('checks manage_competitions for a communityId-scoped competition', async () => {
    const { service, communities } = makeService();

    await service
      .create('user-1', { ...baseDto, communityId: 'community-1' })
      .catch(() => {});

    expect(communities.assertPermission).toHaveBeenCalledWith(
      'community-1',
      'user-1',
      'manage_competitions',
    );
  });

  it('never checks community permission for a standalone (no communityId) competition', async () => {
    const { service, communities } = makeService();

    await service
      .create('user-1', { ...baseDto, communityId: undefined })
      .catch(() => {});

    expect(communities.assertPermission).not.toHaveBeenCalled();
  });
});

// Phase 3 (dedicated Match page) — CompetitionsService.getMatchDetail.
// Deliberately exercises the REAL assertViewable (not stubbed) by mocking
// the Prisma calls it depends on, so these tests prove the actual
// composed authorization path, not just that some method got called.
describe('CompetitionsService.getMatchDetail', () => {
  const FIXTURE_CARD = {
    type: 'matchResult',
    matchRefType: 'fixture' as const,
    matchRef: 'fixture-1',
    winner: {
      name: 'Ali',
      initials: 'A',
      tone: 'a1',
      avatarUrl: null,
      userId: 'user-winner',
    },
    loser: {
      name: 'Sara',
      initials: 'S',
      tone: 'a2',
      avatarUrl: null,
      userId: 'user-loser',
    },
  };
  const AD_HOC_CARD = {
    type: 'matchResult',
    matchRefType: 'activity' as const,
    matchRef: 'EVT-1',
    winner: {
      name: 'Ali',
      initials: 'A',
      tone: 'a1',
      avatarUrl: null,
      userId: 'user-winner',
    },
    loser: {
      name: 'Sara',
      initials: 'S',
      tone: 'a2',
      avatarUrl: null,
      userId: 'user-loser',
    },
  };
  const PUBLIC_COMPETITION = {
    createdByUserId: 'organizer-1',
    communityId: 'community-1',
    community: { visibility: 'public' },
  };
  const PRIVATE_COMPETITION = {
    createdByUserId: 'organizer-1',
    communityId: 'community-1',
    community: { visibility: 'private' },
  };
  const BOTH_PUBLIC_USERS = [
    { id: 'user-winner', profileVisibility: 'public' },
    { id: 'user-loser', profileVisibility: 'public' },
  ];

  it('404s when the Activity is not a matchResult', async () => {
    const { service, activity } = makeService();
    (activity.getCardDataForViewer as jest.Mock).mockResolvedValue({
      type: 'poll',
    });

    await expect(service.getMatchDetail('EVT-1', null)).rejects.toThrow(
      'Match not found',
    );
  });

  it('fixture-backed: rejects a non-member of a private-community competition (real assertViewable)', async () => {
    const { service, activity, prisma } = makeService(true, {
      fixture: {
        findUnique: jest.fn().mockResolvedValue({
          stage: { competitionId: 'competition-1' },
          entryA: { memberUserIds: ['user-winner'] },
          entryB: { memberUserIds: ['user-loser'] },
        }),
      },
      competition: {
        findUnique: jest.fn().mockResolvedValue(PRIVATE_COMPETITION),
      },
      membership: { findFirst: jest.fn().mockResolvedValue(null) },
    });
    (activity.getCardDataForViewer as jest.Mock).mockResolvedValue(
      FIXTURE_CARD,
    );

    await expect(
      service.getMatchDetail('EVT-1', 'user-outsider'),
    ).rejects.toThrow('This competition belongs to a private community');
    expect(prisma.competition.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'competition-1' } }),
    );
  });

  it('fixture-backed: rejects when a private participant blocks the viewer', async () => {
    const { service, activity, profileVisibility, prisma } = makeService(true, {
      fixture: {
        findUnique: jest.fn().mockResolvedValue({
          stage: { competitionId: 'competition-1' },
          entryA: { memberUserIds: ['user-winner'] },
          entryB: { memberUserIds: ['user-loser'] },
        }),
      },
      competition: {
        findUnique: jest.fn().mockResolvedValue(PUBLIC_COMPETITION),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'user-winner', profileVisibility: 'private' },
          { id: 'user-loser', profileVisibility: 'public' },
        ]),
      },
    });
    (activity.getCardDataForViewer as jest.Mock).mockResolvedValue(
      FIXTURE_CARD,
    );
    (profileVisibility.canViewParticipantResult as jest.Mock).mockResolvedValue(
      false,
    );

    await expect(
      service.getMatchDetail('EVT-1', 'user-stranger'),
    ).rejects.toThrow('This match is private');
    expect(profileVisibility.canViewParticipantResult).toHaveBeenCalledWith(
      'user-stranger',
      'user-winner',
      'competition-1',
    );
    expect(prisma.competition.findUnique).toHaveBeenCalled(); // assertViewable ran first
  });

  it('fixture-backed: returns the card for a permitted viewer (public competition, public participants)', async () => {
    const { service, activity } = makeService(true, {
      fixture: {
        findUnique: jest.fn().mockResolvedValue({
          stage: { competitionId: 'competition-1' },
          entryA: { memberUserIds: ['user-winner'] },
          entryB: { memberUserIds: ['user-loser'] },
        }),
      },
      competition: {
        findUnique: jest.fn().mockResolvedValue(PUBLIC_COMPETITION),
      },
      user: { findMany: jest.fn().mockResolvedValue(BOTH_PUBLIC_USERS) },
    });
    (activity.getCardDataForViewer as jest.Mock).mockResolvedValue(
      FIXTURE_CARD,
    );

    const result = await service.getMatchDetail('EVT-1', null);
    expect(result).toBe(FIXTURE_CARD);
  });

  it('ad-hoc Friendly Match: rejects when a private participant blocks the viewer, with no competitionId fallback', async () => {
    const { service, activity, profileVisibility } = makeService(true, {
      user: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'user-winner', profileVisibility: 'private' },
          { id: 'user-loser', profileVisibility: 'public' },
        ]),
      },
    });
    (activity.getCardDataForViewer as jest.Mock).mockResolvedValue(AD_HOC_CARD);
    (profileVisibility.canViewParticipantResult as jest.Mock).mockResolvedValue(
      false,
    );

    await expect(
      service.getMatchDetail('EVT-1', 'user-stranger'),
    ).rejects.toThrow('This match is private');
    expect(profileVisibility.canViewParticipantResult).toHaveBeenCalledWith(
      'user-stranger',
      'user-winner',
      null,
    );
  });

  it('ad-hoc Friendly Match: returns the card for a permitted viewer, no Competition lookup at all', async () => {
    const { service, activity, prisma } = makeService(true, {
      user: { findMany: jest.fn().mockResolvedValue(BOTH_PUBLIC_USERS) },
      competition: { findUnique: jest.fn() },
    });
    (activity.getCardDataForViewer as jest.Mock).mockResolvedValue(AD_HOC_CARD);

    const result = await service.getMatchDetail('EVT-1', 'user-winner');
    expect(result).toBe(AD_HOC_CARD);
    expect(prisma.competition.findUnique).not.toHaveBeenCalled();
  });
});
