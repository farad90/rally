import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from './activity.service';

function makeService(overrides: Record<string, unknown> = {}) {
  const prisma = {
    activity: { findUnique: jest.fn() },
    entry: { findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    challenge: { findUnique: jest.fn() },
    ...overrides,
  } as unknown as PrismaService;
  return { service: new ActivityService(prisma), prisma };
}

const winnerEntry = {
  id: 'entry-winner',
  name: null,
  memberUserIds: ['user-winner'],
  standingEntry: { rank: 1 },
};
const loserEntry = {
  id: 'entry-loser',
  name: null,
  memberUserIds: ['user-loser'],
  standingEntry: { rank: 4 },
};
const winnerUser = { name: 'Winner Name', initials: 'WN', tone: 'a1' };
const loserUser = { name: 'Loser Name', initials: 'LN', tone: 'a2' };

describe('ActivityService.getCardData', () => {
  it('resolves a matchResult activity into winner/loser/sets', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-1',
      type: 'matchResult',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      competition: { name: 'Metro Ladder' },
      community: null,
      payload: {
        winnerEntryId: 'entry-winner',
        loserEntryId: 'entry-loser',
        scoreJson: { sets: [{ a: 6, b: 4 }] },
      },
    });
    (prisma.entry.findUnique as jest.Mock)
      .mockResolvedValueOnce(winnerEntry)
      .mockResolvedValueOnce(loserEntry);
    (prisma.user.findUnique as jest.Mock)
      .mockResolvedValueOnce(winnerUser)
      .mockResolvedValueOnce(loserUser);

    const data = await service.getCardData('EVT-1');

    expect(data.winner).toEqual({
      name: 'Winner Name',
      initials: 'WN',
      tone: 'a1',
      rank: 1,
    });
    expect(data.loser).toEqual({
      name: 'Loser Name',
      initials: 'LN',
      tone: 'a2',
      rank: 4,
    });
    expect(data.sets).toEqual([{ a: 6, b: 4 }]);
    expect(data.competitionName).toBe('Metro Ladder');
  });

  it('resolves a challengeIssued activity into challenger/challenged/respondBy', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-2',
      type: 'challengeIssued',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      competition: { name: 'Metro Ladder' },
      community: null,
      payload: {
        challengeId: 'c1',
        challengerEntryId: 'entry-winner',
        challengedEntryId: 'entry-loser',
      },
    });
    (prisma.entry.findUnique as jest.Mock)
      .mockResolvedValueOnce(winnerEntry)
      .mockResolvedValueOnce(loserEntry);
    (prisma.user.findUnique as jest.Mock)
      .mockResolvedValueOnce(winnerUser)
      .mockResolvedValueOnce(loserUser);
    (prisma.challenge.findUnique as jest.Mock).mockResolvedValue({
      respondBy: new Date('2026-01-02T00:00:00Z'),
    });

    const data = await service.getCardData('EVT-2');

    expect(data.challenger?.name).toBe('Winner Name');
    expect(data.challenged?.name).toBe('Loser Name');
    expect(data.respondBy).toBe('2026-01-02T00:00:00.000Z');
  });

  it('throws NotFoundException when the Activity itself does not exist', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(service.getCardData('EVT-missing')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('throws NotFoundException (not a 500) when a referenced Entry was deleted', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-3',
      type: 'matchResult',
      createdAt: new Date(),
      competition: { name: 'Metro Ladder' },
      community: null,
      payload: {
        winnerEntryId: 'gone',
        loserEntryId: 'entry-loser',
        scoreJson: { sets: [] },
      },
    });
    (prisma.entry.findUnique as jest.Mock).mockResolvedValue(null);

    await expect(service.getCardData('EVT-3')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('throws BadRequestException for an activity type with no card renderer', async () => {
    const { service, prisma } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-4',
      type: 'membershipJoined',
      createdAt: new Date(),
      competition: null,
      community: null,
      payload: {},
    });
    await expect(service.getCardData('EVT-4')).rejects.toThrow(
      BadRequestException,
    );
  });
});
