import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PlayerTraitsService } from './player-traits.service';

function makePrisma(overrides: Record<string, unknown> = {}) {
  return {
    fixture: { findUnique: jest.fn() },
    activity: { findUnique: jest.fn() },
    playerTraitSubmission: { create: jest.fn(), findMany: jest.fn() },
    ...overrides,
  } as unknown as PrismaService;
}

const baseDto = {
  ratedUserId: 'user-2',
  matchRef: 'EVT-1',
  matchRefType: 'activity' as const,
  traits: ['competitive', 'fair_play'] as const,
};

// Rally UX/Product PRD Phase 4 — Player Traits reuses Review's own
// assertPlayedEachOther eligibility check (extracted to
// reviews/match-eligibility.ts). These tests confirm the reuse actually
// works end-to-end through PlayerTraitsService, not that the shared
// function itself is correct (reviews.service.spec.ts already covers every
// branch of that in detail).
describe('PlayerTraitsService.create', () => {
  it('rejects submitting traits for yourself', async () => {
    const prisma = makePrisma();
    const service = new PlayerTraitsService(prisma);
    await expect(
      service.create('user-1', { ...baseDto, ratedUserId: 'user-1' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects when the two users did not play each other (eligibility reused from match-eligibility.ts)', async () => {
    const prisma = makePrisma({
      activity: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'EVT-1',
          type: 'matchResult',
          deletedAt: null,
          payload: { winnerUserId: 'user-5', loserUserId: 'user-6' },
        }),
      },
    });
    const service = new PlayerTraitsService(prisma);
    await expect(service.create('user-1', baseDto)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('creates a submission for a real eligible match', async () => {
    const prisma = makePrisma({
      activity: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'EVT-1',
          type: 'matchResult',
          deletedAt: null,
          payload: { winnerUserId: 'user-2', loserUserId: 'user-1' },
        }),
      },
      playerTraitSubmission: {
        create: jest.fn().mockResolvedValue({ id: 'trait-1' }),
      },
    });
    const service = new PlayerTraitsService(prisma);
    const result = await service.create('user-1', baseDto);
    expect(result).toEqual({ id: 'trait-1' });
  });

  it('surfaces a duplicate (rater, rated, match) submission as a 409', async () => {
    const prisma = makePrisma({
      activity: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'EVT-1',
          type: 'matchResult',
          deletedAt: null,
          payload: { winnerUserId: 'user-2', loserUserId: 'user-1' },
        }),
      },
      playerTraitSubmission: {
        create: jest.fn().mockRejectedValue(
          new Prisma.PrismaClientKnownRequestError('duplicate', {
            code: 'P2002',
            clientVersion: 'test',
          }),
        ),
      },
    });
    const service = new PlayerTraitsService(prisma);
    await expect(service.create('user-1', baseDto)).rejects.toThrow(
      ConflictException,
    );
  });
});

describe('PlayerTraitsService.getAggregate', () => {
  it('returns zero submissions and no traits for a user with none yet', async () => {
    const prisma = makePrisma({
      playerTraitSubmission: { findMany: jest.fn().mockResolvedValue([]) },
    });
    const service = new PlayerTraitsService(prisma);
    const result = await service.getAggregate('user-2');
    expect(result).toEqual({ totalSubmissions: 0, traits: [] });
  });

  it('hides a tag below the display threshold (2 submissions, threshold is 3)', async () => {
    const prisma = makePrisma({
      playerTraitSubmission: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { traits: ['competitive'] },
            { traits: ['competitive'] },
          ]),
      },
    });
    const service = new PlayerTraitsService(prisma);
    const result = await service.getAggregate('user-2');
    expect(result.totalSubmissions).toBe(2);
    expect(result.traits).toEqual([]);
  });

  it('shows a tag at/above the threshold, sorted by frequency desc, never exposing rater identity', async () => {
    const prisma = makePrisma({
      playerTraitSubmission: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { traits: ['competitive', 'fair_play'] },
            { traits: ['competitive', 'fair_play'] },
            { traits: ['competitive', 'fair_play'] },
            { traits: ['competitive'] },
          ]),
      },
    });
    const service = new PlayerTraitsService(prisma);
    const result = await service.getAggregate('user-2');
    expect(result.totalSubmissions).toBe(4);
    expect(result.traits).toEqual([
      { tag: 'competitive', count: 4 },
      { tag: 'fair_play', count: 3 },
    ]);
    // Confirms the aggregate query never selects raterUserId at all.
    expect(
      (prisma.playerTraitSubmission.findMany as jest.Mock).mock.calls[0][0]
        .select,
    ).toEqual({ traits: true });
  });
});
