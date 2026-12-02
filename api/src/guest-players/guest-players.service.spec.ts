import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { GuestPlayersService } from './guest-players.service';

function guest(id: string, name: string, phone: string | null = null) {
  return {
    id,
    ownerUserId: 'org',
    name,
    phone,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function makeService() {
  let nextId = 0;
  const prisma = {
    guestPlayer: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(({ data }: { data: { name: string; phone: string } }) =>
        Promise.resolve(guest(`g${++nextId}`, data.name, data.phone)),
      ),
      update: jest.fn(),
      delete: jest.fn(),
    },
    user: { findMany: jest.fn().mockResolvedValue([]) },
    entry: {
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    },
  };
  return {
    prisma,
    service: new GuestPlayersService(prisma as unknown as PrismaService),
  };
}

describe('GuestPlayersService.resolveEntries', () => {
  it('passes entries without guests through and touches no table', async () => {
    const { service, prisma } = makeService();
    const entries = [
      { type: 'player' as const, memberUserIds: ['u1'], name: 'U' },
    ];
    await expect(service.resolveEntries('org', entries)).resolves.toMatchObject(
      entries,
    );
    expect(prisma.guestPlayer.create).not.toHaveBeenCalled();
  });

  it('creates guests with canonical numbers and names the entry', async () => {
    const { service, prisma } = makeService();
    prisma.user.findMany.mockResolvedValue([{ id: 'u1', name: 'Sara' }]);
    const [solo, pair] = await service.resolveEntries('org', [
      {
        type: 'player',
        memberUserIds: [],
        guests: [{ name: ' Ali ', phone: '۰۹۱۲۱۲۳۴۵۶۷' }],
      },
      { type: 'pair', memberUserIds: ['u1'], guests: [{ name: 'Reza' }] },
    ]);
    expect(solo).toMatchObject({ name: 'Ali', guestPlayerIds: ['g1'] });
    expect(pair).toMatchObject({
      name: 'Sara + Reza',
      memberUserIds: ['u1'],
      guestPlayerIds: ['g2'],
    });
    expect(prisma.guestPlayer.create).toHaveBeenNthCalledWith(1, {
      data: { ownerUserId: 'org', name: 'Ali', phone: '+989121234567' },
    });
  });

  it('stores an English name only when one is given', async () => {
    const { service, prisma } = makeService();
    await service.resolveEntries('org', [
      {
        type: 'player',
        memberUserIds: [],
        guests: [{ name: 'علی', nameEn: ' Ali ', phone: '09121234567' }],
      },
      {
        type: 'player',
        memberUserIds: [],
        guests: [{ name: 'رضا', nameEn: '  ' }],
      },
    ]);
    expect(prisma.guestPlayer.create).toHaveBeenNthCalledWith(1, {
      data: {
        ownerUserId: 'org',
        name: 'علی',
        nameEn: 'Ali',
        phone: '+989121234567',
      },
    });
    expect(prisma.guestPlayer.create).toHaveBeenNthCalledWith(2, {
      data: { ownerUserId: 'org', name: 'رضا', phone: null },
    });
  });

  it("reuses the organizer's guest with the same number", async () => {
    const { service, prisma } = makeService();
    prisma.guestPlayer.findFirst.mockResolvedValue(
      guest('old', 'Ali', '+989121234567'),
    );
    const [entry] = await service.resolveEntries('org', [
      {
        type: 'player',
        memberUserIds: [],
        guests: [{ name: 'Ali R', phone: '09121234567' }],
      },
    ]);
    expect(entry.guestPlayerIds).toEqual(['old']);
    expect(prisma.guestPlayer.create).not.toHaveBeenCalled();
  });

  it("rejects another organizer's guest id", async () => {
    const { service } = makeService();
    await expect(
      service.resolveEntries('org', [
        {
          type: 'player',
          memberUserIds: [],
          guests: [{ guestPlayerId: 'not-mine' }],
        },
      ]),
    ).rejects.toThrow(NotFoundException);
  });

  it.each([
    [
      'the same number twice',
      [
        {
          type: 'player' as const,
          memberUserIds: [],
          guests: [{ name: 'A', phone: '09121234567' }],
        },
        {
          type: 'player' as const,
          memberUserIds: [],
          guests: [{ name: 'B', phone: '+989121234567' }],
        },
      ],
    ],
    [
      'an invalid number',
      [
        {
          type: 'player' as const,
          memberUserIds: [],
          guests: [{ name: 'A', phone: '123' }],
        },
      ],
    ],
    [
      'two people in a singles entry',
      [
        {
          type: 'player' as const,
          memberUserIds: ['u1'],
          guests: [{ name: 'A' }],
        },
      ],
    ],
  ])('rejects %s before writing anything', async (_label, entries) => {
    const { service, prisma } = makeService();
    await expect(service.resolveEntries('org', entries)).rejects.toThrow(
      BadRequestException,
    );
    expect(prisma.guestPlayer.create).not.toHaveBeenCalled();
  });
});

describe('GuestPlayersService update/remove', () => {
  it('pushes a corrected name into entry names, leaving team names alone', async () => {
    const { service, prisma } = makeService();
    prisma.guestPlayer.findFirst.mockResolvedValue(guest('g1', 'Alii'));
    prisma.guestPlayer.update.mockResolvedValue(guest('g1', 'Ali'));
    prisma.entry.findMany.mockResolvedValue([
      { id: 'e1', name: 'Sara + Alii' },
      { id: 'e2', name: 'The Aces' },
    ]);

    await service.update('org', 'g1', { name: 'Ali' });

    expect(prisma.entry.update).toHaveBeenCalledTimes(1);
    expect(prisma.entry.update).toHaveBeenCalledWith({
      where: { id: 'e1' },
      data: { name: 'Sara + Ali' },
    });
  });

  it('refuses to delete a guest who is in a competition', async () => {
    const { service, prisma } = makeService();
    prisma.guestPlayer.findFirst.mockResolvedValue(guest('g1', 'Ali'));
    prisma.entry.count.mockResolvedValue(1);
    await expect(service.remove('org', 'g1')).rejects.toThrow(
      ConflictException,
    );
    expect(prisma.guestPlayer.delete).not.toHaveBeenCalled();
  });

  it("does not expose another organizer's guest", async () => {
    const { service } = makeService();
    await expect(
      service.update('intruder', 'g1', { name: 'x' }),
    ).rejects.toThrow(NotFoundException);
  });
});
