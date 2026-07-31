import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AdminCoachVerificationsService } from './admin-coach-verifications.service';

function makeProfile(overrides: Record<string, unknown> = {}) {
  return {
    userId: 'coach-1',
    verificationStatus: 'pending',
    verificationNotes: null,
    verifiedByUserId: null,
    verifiedAt: null,
    user: {
      id: 'coach-1',
      name: 'Coach Name',
      city: 'Tehran',
      avatarUrl: null,
    },
    ...overrides,
  };
}

describe('AdminCoachVerificationsService', () => {
  function makeService(profileOverrides: Record<string, unknown> = {}) {
    const profile = makeProfile(profileOverrides);
    const findMany = jest.fn().mockResolvedValue([profile]);
    const findUnique = jest.fn().mockResolvedValue(profile);
    const update = jest
      .fn()
      .mockImplementation(({ data }) =>
        Promise.resolve({ ...profile, ...data }),
      );
    const prisma = {
      coachProfile: { findMany, findUnique, update },
    } as unknown as PrismaService;
    return {
      service: new AdminCoachVerificationsService(prisma),
      prisma,
      profile,
    };
  }

  it('search() filters by status when given', async () => {
    const { service, prisma } = makeService();
    await service.search('pending');
    const where = (prisma.coachProfile.findMany as jest.Mock).mock.calls[0][0]
      .where;
    expect(where).toEqual({ verificationStatus: 'pending' });
  });

  it('search() returns everything when no status filter is given', async () => {
    const { service, prisma } = makeService();
    await service.search();
    const where = (prisma.coachProfile.findMany as jest.Mock).mock.calls[0][0]
      .where;
    expect(where).toEqual({});
  });

  it('getByUserId() throws NotFoundException for a coach with no profile', async () => {
    const prisma = {
      coachProfile: { findUnique: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const service = new AdminCoachVerificationsService(prisma);
    await expect(service.getByUserId('ghost')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('verify() sets verified + audit fields, notes optional', async () => {
    const { service, prisma } = makeService();
    const result = await service.verify('coach-1', 'admin-1', undefined);
    expect(result.verificationStatus).toBe('verified');
    expect(result.verifiedByUserId).toBe('admin-1');
    expect(result.verifiedAt).toBeInstanceOf(Date);
    expect(prisma.coachProfile.update as jest.Mock).toHaveBeenCalled();
  });

  it('reject() sets rejected + audit fields + required notes', async () => {
    const { service, prisma } = makeService();
    const result = await service.reject(
      'coach-1',
      'admin-1',
      'Docs are illegible',
    );
    expect(result.verificationStatus).toBe('rejected');
    expect(result.verificationNotes).toBe('Docs are illegible');
    expect(prisma.coachProfile.update as jest.Mock).toHaveBeenCalled();
  });
});
