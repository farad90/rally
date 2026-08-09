import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { VenuesService } from './venues.service';

function makeService(overrides: Record<string, unknown> = {}) {
  const prisma = {
    venue: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    fixture: { findMany: jest.fn().mockResolvedValue([]) },
    ...overrides,
  } as unknown as PrismaService;
  return { service: new VenuesService(prisma), prisma };
}

describe('VenuesService', () => {
  it('creates a venue attributed to the caller', async () => {
    const { service, prisma } = makeService();
    (prisma.venue.create as jest.Mock).mockResolvedValue({ id: 'v1' });

    await service.create('user-1', {
      name: 'Riverside Club',
      city: 'Tehran',
      courts: ['Court 1', 'Court 2'],
    });

    expect(prisma.venue.create).toHaveBeenCalledWith({
      data: {
        name: 'Riverside Club',
        city: 'Tehran',
        courts: ['Court 1', 'Court 2'],
        communityId: undefined,
        createdByUserId: 'user-1',
      },
    });
  });

  it('lists venues filtered by name and city', async () => {
    const { service, prisma } = makeService();
    (prisma.venue.findMany as jest.Mock).mockResolvedValue([]);

    await service.list('river', 'Tehran');

    expect(prisma.venue.findMany).toHaveBeenCalledWith({
      where: {
        name: { contains: 'river', mode: 'insensitive' },
        city: { equals: 'Tehran', mode: 'insensitive' },
      },
      orderBy: { name: 'asc' },
    });
  });

  it('returns a venue by id', async () => {
    const { service, prisma } = makeService();
    (prisma.venue.findUnique as jest.Mock).mockResolvedValue({
      id: 'v1',
      name: 'X',
    });
    const venue = await service.getById('v1');
    expect(venue).toEqual({ id: 'v1', name: 'X' });
  });

  it('throws NotFoundException for a missing venue', async () => {
    const { service, prisma } = makeService();
    (prisma.venue.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(service.getById('missing')).rejects.toThrow(NotFoundException);
  });
});
