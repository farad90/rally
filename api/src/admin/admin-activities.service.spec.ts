import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AdminActivitiesService } from './admin-activities.service';

const NOW = new Date('2026-07-31T00:00:00.000Z');

function makeActivity(overrides: Record<string, unknown> = {}) {
  return {
    id: 'EVT-ABCD',
    type: 'matchResult',
    competitionId: null,
    communityId: 'community-1',
    payload: {},
    visibility: 'public',
    createdAt: NOW,
    deletedAt: null,
    deletedBy: null,
    community: { id: 'community-1', name: 'Test Community' },
    ...overrides,
  };
}

describe('AdminActivitiesService', () => {
  function makeService(activityOverrides: Record<string, unknown> = {}) {
    const activity = makeActivity(activityOverrides);
    const findMany = jest.fn().mockResolvedValue([activity]);
    const findUnique = jest.fn().mockResolvedValue(activity);
    const update = jest
      .fn()
      .mockImplementation(({ data }) =>
        Promise.resolve({ ...activity, ...data }),
      );
    const prisma = {
      activity: { findMany, findUnique, update },
    } as unknown as PrismaService;
    return { service: new AdminActivitiesService(prisma), prisma, activity };
  }

  it('search() excludes deleted activities by default', async () => {
    const { service, prisma } = makeService();
    await service.search({});
    const where = (prisma.activity.findMany as jest.Mock).mock.calls[0][0]
      .where;
    expect(where.deletedAt).toBeNull();
  });

  it('search() includes deleted activities when includeDeleted is true', async () => {
    const { service, prisma } = makeService();
    await service.search({ includeDeleted: true });
    const where = (prisma.activity.findMany as jest.Mock).mock.calls[0][0]
      .where;
    expect(where.deletedAt).toBeUndefined();
  });

  it('search() filters by EVT id substring, case-insensitive', async () => {
    const { service, prisma } = makeService();
    await service.search({ q: 'abcd' });
    const where = (prisma.activity.findMany as jest.Mock).mock.calls[0][0]
      .where;
    expect(where.id).toEqual({ contains: 'abcd', mode: 'insensitive' });
  });

  it('getById() throws NotFoundException for a missing activity', async () => {
    const prisma = {
      activity: { findUnique: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const service = new AdminActivitiesService(prisma);
    await expect(service.getById('nope')).rejects.toThrow(NotFoundException);
  });

  it('getById() returns an already-deleted activity (no 404)', async () => {
    const { service } = makeService({ deletedAt: NOW, deletedBy: 'admin-1' });
    await expect(service.getById('EVT-ABCD')).resolves.toMatchObject({
      deletedAt: NOW,
    });
  });

  it('softDelete() sets deletedAt/deletedBy', async () => {
    const { service, prisma } = makeService();
    const result = await service.softDelete('EVT-ABCD', 'admin-1');
    expect(result.deletedAt).toBeInstanceOf(Date);
    expect(result.deletedBy).toBe('admin-1');
    expect(prisma.activity.update).toHaveBeenCalled();
  });

  it('softDelete() is idempotent on an already-deleted activity', async () => {
    const { service, prisma } = makeService({
      deletedAt: NOW,
      deletedBy: 'admin-1',
    });
    const result = await service.softDelete('EVT-ABCD', 'admin-2');
    expect(result.deletedBy).toBe('admin-1'); // unchanged, not overwritten
    expect(prisma.activity.update).not.toHaveBeenCalled();
  });

  it('restore() clears deletedAt/deletedBy', async () => {
    const { service, prisma } = makeService({
      deletedAt: NOW,
      deletedBy: 'admin-1',
    });
    const result = await service.restore('EVT-ABCD');
    expect(result.deletedAt).toBeNull();
    expect(result.deletedBy).toBeNull();
    expect(prisma.activity.update).toHaveBeenCalled();
  });

  it('restore() is a no-op on a non-deleted activity', async () => {
    const { service, prisma } = makeService();
    await service.restore('EVT-ABCD');
    expect(prisma.activity.update).not.toHaveBeenCalled();
  });
});
