import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminFeatureFlagsService } from './admin-feature-flags.service';

function makeFlag(overrides: Record<string, unknown> = {}) {
  return {
    key: 'new_onboarding_flow',
    name: 'New onboarding flow',
    description: 'The redesigned signup wizard',
    enabled: false,
    rolloutPercentage: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeService(flagOverrides: Record<string, unknown> = {}) {
  const flag = makeFlag(flagOverrides);
  const findMany = jest.fn().mockResolvedValue([flag]);
  const findUnique = jest.fn().mockResolvedValue(flag);
  const create = jest.fn().mockResolvedValue(flag);
  const update = jest
    .fn()
    .mockImplementation(({ data }) => Promise.resolve({ ...flag, ...data }));
  const del = jest.fn().mockResolvedValue(flag);
  const prisma = {
    featureFlag: { findMany, findUnique, create, update, delete: del },
  } as unknown as PrismaService;
  return {
    service: new AdminFeatureFlagsService(prisma),
    prisma,
    flag,
    findMany,
    findUnique,
    create,
    update,
    del,
  };
}

describe('AdminFeatureFlagsService', () => {
  it('list returns every flag ordered by key', async () => {
    const { service, findMany } = makeService();
    const result = await service.list();
    expect(result).toHaveLength(1);
    expect(findMany).toHaveBeenCalledWith({ orderBy: { key: 'asc' } });
  });

  it('getByKey returns the flag when it exists', async () => {
    const { service } = makeService();
    const result = await service.getByKey('new_onboarding_flow');
    expect(result.key).toBe('new_onboarding_flow');
  });

  it('getByKey throws NotFoundException when it does not exist', async () => {
    const { service, prisma } = makeService();
    (prisma.featureFlag.findUnique as jest.Mock).mockResolvedValueOnce(null);
    await expect(service.getByKey('missing')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('create defaults enabled to false and rolloutPercentage to null when omitted', async () => {
    const { service, create } = makeService();
    await service.create({ key: 'k', name: 'K', description: 'd' });
    expect(create).toHaveBeenCalledWith({
      data: {
        key: 'k',
        name: 'K',
        description: 'd',
        enabled: false,
        rolloutPercentage: null,
      },
    });
  });

  it('create surfaces a duplicate key as ConflictException, not a raw Prisma error', async () => {
    const { service, prisma } = makeService();
    (prisma.featureFlag.create as jest.Mock).mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'x',
      }),
    );
    await expect(
      service.create({
        key: 'new_onboarding_flow',
        name: 'N',
        description: 'd',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('update only writes fields that were actually provided', async () => {
    const { service, update } = makeService();
    await service.update('new_onboarding_flow', { enabled: true });
    expect(update).toHaveBeenCalledWith({
      where: { key: 'new_onboarding_flow' },
      data: { enabled: true },
    });
  });

  it('update writes an explicit null rolloutPercentage (clearing a partial rollout back to plain on/off)', async () => {
    const { service, update } = makeService();
    await service.update('new_onboarding_flow', { rolloutPercentage: null });
    expect(update).toHaveBeenCalledWith({
      where: { key: 'new_onboarding_flow' },
      data: { rolloutPercentage: null },
    });
  });

  it('update throws NotFoundException for an unknown key before ever calling prisma.update', async () => {
    const { service, prisma, update } = makeService();
    (prisma.featureFlag.findUnique as jest.Mock).mockResolvedValueOnce(null);
    await expect(service.update('missing', { enabled: true })).rejects.toThrow(
      NotFoundException,
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('remove deletes an existing flag and confirms', async () => {
    const { service, del } = makeService();
    const result = await service.remove('new_onboarding_flow');
    expect(result).toEqual({ key: 'new_onboarding_flow', deleted: true });
    expect(del).toHaveBeenCalledWith({ where: { key: 'new_onboarding_flow' } });
  });

  it('remove throws NotFoundException for an unknown key', async () => {
    const { service, prisma } = makeService();
    (prisma.featureFlag.findUnique as jest.Mock).mockResolvedValueOnce(null);
    await expect(service.remove('missing')).rejects.toThrow(NotFoundException);
  });
});
