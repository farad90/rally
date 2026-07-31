import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TelegramVerifier } from '../communities/telegram-verifier';
import { AdminCommunitiesService } from './admin-communities.service';

function makeCommunity(overrides: Record<string, unknown> = {}) {
  return {
    id: 'community-1',
    name: 'Metro Tennis Club',
    telegramGroupId: null,
    telegramGroupLanguage: null,
    telegramEnabled: true,
    _count: { memberships: 3 },
    ...overrides,
  };
}

describe('AdminCommunitiesService', () => {
  function makeService(
    communityOverrides: Record<string, unknown> = {},
    verifierOverrides: Partial<TelegramVerifier> = {},
  ) {
    const community = makeCommunity(communityOverrides);
    const findMany = jest.fn().mockResolvedValue([community]);
    const findUnique = jest.fn().mockResolvedValue(community);
    const update = jest
      .fn()
      .mockImplementation(({ data }) =>
        Promise.resolve({ ...community, ...data }),
      );
    const prisma = {
      community: { findMany, findUnique, update },
    } as unknown as PrismaService;
    const telegramVerifier = {
      isMemberOfGroup: jest.fn(),
      getGroupInfo: jest
        .fn()
        .mockResolvedValue({ ok: true, title: 'Test Group' }),
      ...verifierOverrides,
    };
    return {
      service: new AdminCommunitiesService(prisma, telegramVerifier),
      prisma,
      telegramVerifier,
      community,
    };
  }

  it('search() has no visibility filter — private communities are included', async () => {
    const { service, prisma } = makeService();
    await service.search('metro');
    const where = (prisma.community.findMany as jest.Mock).mock.calls[0][0]
      .where;
    expect(where).not.toHaveProperty('visibility');
    expect(where.name).toEqual({ contains: 'metro', mode: 'insensitive' });
  });

  it('getById() throws NotFoundException for a missing community', async () => {
    const prisma = {
      community: { findUnique: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const verifier = { getGroupInfo: jest.fn() } as unknown as TelegramVerifier;
    const service = new AdminCommunitiesService(prisma, verifier);
    await expect(service.getById('nope')).rejects.toThrow(NotFoundException);
  });

  it('updateTelegram() only writes the fields provided', async () => {
    const { service, prisma } = makeService();
    await service.updateTelegram('community-1', { telegramEnabled: false });
    const data = (prisma.community.update as jest.Mock).mock.calls[0][0].data;
    expect(data).toEqual({ telegramEnabled: false });
  });

  it('updateTelegram() can explicitly clear telegramGroupId (unlink)', async () => {
    const { service, prisma } = makeService();
    await service.updateTelegram('community-1', { telegramGroupId: null });
    const data = (prisma.community.update as jest.Mock).mock.calls[0][0].data;
    expect(data.telegramGroupId).toBeNull();
  });

  it('bridgeStatus() reports not-linked when no group is configured', async () => {
    const { service } = makeService({ telegramGroupId: null });
    const result = await service.bridgeStatus('community-1');
    expect(result).toMatchObject({ linked: false, botConnected: false });
  });

  it('bridgeStatus() calls getGroupInfo and reports connected when linked and reachable', async () => {
    const { service, telegramVerifier } = makeService({
      telegramGroupId: 'grp1',
    });
    const result = await service.bridgeStatus('community-1');
    expect(telegramVerifier.getGroupInfo).toHaveBeenCalledWith('grp1');
    expect(result).toMatchObject({
      linked: true,
      botConnected: true,
      groupTitle: 'Test Group',
    });
  });

  it('bridgeStatus() surfaces the error when linked but the bot cannot reach the group', async () => {
    const { service } = makeService(
      { telegramGroupId: 'grp1' },
      {
        getGroupInfo: jest
          .fn()
          .mockResolvedValue({ ok: false, error: 'chat not found' }),
      },
    );
    const result = await service.bridgeStatus('community-1');
    expect(result).toMatchObject({
      linked: true,
      botConnected: false,
      error: 'chat not found',
    });
  });
});
