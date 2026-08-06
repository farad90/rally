import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ReviewsService } from './reviews.service';

function makePrisma(overrides: Record<string, unknown> = {}) {
  return {
    fixture: { findUnique: jest.fn() },
    activity: { findUnique: jest.fn() },
    review: { create: jest.fn(), findMany: jest.fn() },
    ...overrides,
  } as unknown as PrismaService;
}

const baseDto = {
  reviewedUserId: 'user-2',
  matchRef: 'ref-1',
  matchRefType: 'fixture' as const,
  sportsmanship: 5,
  communication: 5,
  punctuality: 5,
  overall: 5,
  wouldPlayAgain: true,
};

describe('ReviewsService.create — eligibility (§11)', () => {
  it('rejects reviewing yourself', async () => {
    const prisma = makePrisma();
    const service = new ReviewsService(prisma);
    await expect(
      service.create('user-1', { ...baseDto, reviewedUserId: 'user-1' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects a fixture-backed review when the fixture has no confirmed result', async () => {
    const prisma = makePrisma();
    (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({
      id: 'fix-1',
      entryA: { memberUserIds: ['user-1'] },
      entryB: { memberUserIds: ['user-2'] },
      result: { confirmedByUserId: null },
    });
    const service = new ReviewsService(prisma);
    await expect(
      service.create('user-1', { ...baseDto, matchRef: 'fix-1' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects a fixture-backed review when the two users never played each other', async () => {
    const prisma = makePrisma();
    (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({
      id: 'fix-1',
      entryA: { memberUserIds: ['user-1'] },
      entryB: { memberUserIds: ['user-3'] },
      result: { confirmedByUserId: 'user-1' },
    });
    const service = new ReviewsService(prisma);
    await expect(
      service.create('user-1', { ...baseDto, matchRef: 'fix-1' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows a review for a real confirmed fixture-backed opposing match', async () => {
    const prisma = makePrisma();
    (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({
      id: 'fix-1',
      entryA: { memberUserIds: ['user-1'] },
      entryB: { memberUserIds: ['user-2'] },
      result: { confirmedByUserId: 'user-2' },
    });
    (prisma.review.create as jest.Mock).mockResolvedValue({
      id: 'rev-1',
      reviewerUserId: 'user-1',
      reviewedUserId: 'user-2',
      matchRef: 'fix-1',
      matchRefType: 'fixture',
      sportsmanship: 5,
      communication: 5,
      punctuality: 5,
      overall: 5,
      wouldPlayAgain: true,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });
    const service = new ReviewsService(prisma);
    const result = await service.create('user-1', {
      ...baseDto,
      matchRef: 'fix-1',
    });
    expect(result.id).toBe('rev-1');
  });

  it('rejects an activity-backed review that is not a Friendly Match matchResult', async () => {
    const prisma = makePrisma();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-1',
      type: 'matchResult',
      deletedAt: null,
      payload: { winnerEntryId: 'e-1', loserEntryId: 'e-2' }, // real fixture-backed shape
    });
    const service = new ReviewsService(prisma);
    await expect(
      service.create('user-1', {
        ...baseDto,
        matchRef: 'EVT-1',
        matchRefType: 'activity',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects an activity-backed review for a match the reviewer/reviewed did not both play', async () => {
    const prisma = makePrisma();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-1',
      type: 'matchResult',
      deletedAt: null,
      payload: {
        winnerUserId: 'user-1',
        loserUserId: 'user-3',
        friendly: true,
      },
    });
    const service = new ReviewsService(prisma);
    await expect(
      service.create('user-1', {
        ...baseDto,
        matchRef: 'EVT-1',
        matchRefType: 'activity',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows a review for a confirmed Friendly Match matchResult Activity', async () => {
    const prisma = makePrisma();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-1',
      type: 'matchResult',
      deletedAt: null,
      payload: {
        winnerUserId: 'user-2',
        loserUserId: 'user-1',
        friendly: true,
      },
    });
    (prisma.review.create as jest.Mock).mockResolvedValue({
      id: 'rev-1',
      reviewerUserId: 'user-1',
      reviewedUserId: 'user-2',
      matchRef: 'EVT-1',
      matchRefType: 'activity',
      sportsmanship: 5,
      communication: 5,
      punctuality: 5,
      overall: 5,
      wouldPlayAgain: true,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });
    const service = new ReviewsService(prisma);
    const result = await service.create('user-1', {
      ...baseDto,
      matchRef: 'EVT-1',
      matchRefType: 'activity',
    });
    expect(result.id).toBe('rev-1');
  });

  it('rejects a match that no longer exists', async () => {
    const prisma = makePrisma();
    (prisma.fixture.findUnique as jest.Mock).mockResolvedValue(null);
    const service = new ReviewsService(prisma);
    await expect(
      service.create('user-1', { ...baseDto, matchRef: 'missing' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('surfaces a duplicate (reviewer, reviewed, match) review as a 409, not a raw Prisma error', async () => {
    const prisma = makePrisma();
    (prisma.fixture.findUnique as jest.Mock).mockResolvedValue({
      id: 'fix-1',
      entryA: { memberUserIds: ['user-1'] },
      entryB: { memberUserIds: ['user-2'] },
      result: { confirmedByUserId: 'user-2' },
    });
    (prisma.review.create as jest.Mock).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    const service = new ReviewsService(prisma);
    await expect(
      service.create('user-1', { ...baseDto, matchRef: 'fix-1' }),
    ).rejects.toThrow(ConflictException);
  });
});

describe('ReviewsService.getAggregate (§11)', () => {
  it('returns nulls when the user has no reviews yet', async () => {
    const prisma = makePrisma();
    (prisma.review.findMany as jest.Mock).mockResolvedValue([]);
    const service = new ReviewsService(prisma);
    const result = await service.getAggregate('user-2');
    expect(result).toEqual({
      reviewCount: 0,
      averageSportsmanship: null,
      averageCommunication: null,
      averagePunctuality: null,
      averageOverall: null,
      wouldPlayAgainPercent: null,
    });
  });

  it('averages each category and computes the would-play-again percentage', async () => {
    const prisma = makePrisma();
    (prisma.review.findMany as jest.Mock).mockResolvedValue([
      {
        sportsmanship: 5,
        communication: 5,
        punctuality: 5,
        overall: 5,
        wouldPlayAgain: true,
      },
      {
        sportsmanship: 3,
        communication: 3,
        punctuality: 3,
        overall: 3,
        wouldPlayAgain: false,
      },
    ]);
    const service = new ReviewsService(prisma);
    const result = await service.getAggregate('user-2');
    expect(result.reviewCount).toBe(2);
    expect(result.averageSportsmanship).toBe(4);
    expect(result.wouldPlayAgainPercent).toBe(50);
  });
});
