import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TelegramVerifier } from './telegram-verifier';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CommunitiesService } from './communities.service';

function makeService(prismaOverrides: Record<string, unknown> = {}) {
  const prisma = {
    community: {
      create: jest.fn(),
      findUnique: jest.fn(),
    },
    membership: {
      findFirst: jest.fn().mockResolvedValue(null),
      findUnique: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn(),
      create: jest.fn(),
    },
    role: {
      upsert: jest.fn().mockResolvedValue(undefined),
    },
    ...prismaOverrides,
  } as unknown as PrismaService;

  const telegramVerifier = {} as unknown as TelegramVerifier;
  const activity = {
    create: jest.fn().mockResolvedValue({ id: 'EVT-1' }),
  } as unknown as ActivityService;
  const notifications = {
    notify: jest.fn().mockResolvedValue(undefined),
  } as unknown as NotificationsService;

  return {
    service: new CommunitiesService(
      prisma,
      telegramVerifier,
      activity,
      notifications,
    ),
    prisma,
  };
}

// Spelled out rather than imported, so widening the shared select fails here.
const PUBLIC_FIELDS = {
  id: true,
  name: true,
  username: true,
  initials: true,
  tone: true,
  avatarUrl: true,
};

const activeMembership = (
  role: 'member' | 'admin' | 'founder',
  adminPermissions: string[] = [],
) => ({
  id: 'm1',
  communityId: 'community-1',
  userId: 'user-1',
  status: 'active',
  role,
  adminPermissions,
});

describe('CommunitiesService.listMembers', () => {
  function setup(visibility: 'public' | 'private') {
    const made = makeService();
    (made.prisma.community.findUnique as jest.Mock).mockResolvedValue({
      visibility,
    });
    return made;
  }

  it("selects only members' public identity fields", async () => {
    const { service, prisma } = setup('public');

    await service.listMembers('community-1', null);

    expect(prisma.membership.findMany as jest.Mock).toHaveBeenCalledWith({
      where: { communityId: 'community-1', status: 'active' },
      include: { user: { select: PUBLIC_FIELDS } },
    });
  });

  it.each([null, 'outsider'])(
    'rejects a private community for viewer %s',
    async (viewer) => {
      const { service, prisma } = setup('private');

      await expect(
        service.listMembers('community-1', viewer, 'requested'),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.membership.findMany as jest.Mock).not.toHaveBeenCalled();
    },
  );

  it('lets an active member of a private community read it', async () => {
    const { service, prisma } = setup('private');
    (prisma.membership.findFirst as jest.Mock).mockResolvedValue(
      activeMembership('member'),
    );

    await service.listMembers('community-1', 'user-1');

    expect(prisma.membership.findFirst as jest.Mock).toHaveBeenCalledWith({
      where: {
        communityId: 'community-1',
        userId: 'user-1',
        status: 'active',
      },
    });
    expect(prisma.membership.findMany as jest.Mock).toHaveBeenCalled();
  });
});

describe('CommunitiesService.create', () => {
  it('rejects a user who already founds another active Community', async () => {
    const { service, prisma } = makeService();
    (prisma.membership.findFirst as jest.Mock).mockResolvedValue({
      id: 'existing-founder-membership',
    });

    await expect(
      service.create('user-1', {
        name: 'Second Club',
        sports: ['tennis'],
      }),
    ).rejects.toThrow(ConflictException);
    expect(prisma.community.create).not.toHaveBeenCalled();
  });

  it('creates the Community with the caller as Founder and grants RoleType.organizer', async () => {
    const { service, prisma } = makeService();
    (prisma.community.create as jest.Mock).mockResolvedValue({
      id: 'community-1',
      memberships: [],
    });

    await service.create('user-1', {
      name: 'Mountain Fox',
      sports: ['tennis'],
    });

    expect(prisma.community.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          memberships: {
            create: { userId: 'user-1', role: 'founder', status: 'active' },
          },
        }),
      }),
    );
    expect(prisma.role.upsert).toHaveBeenCalledWith({
      where: { userId_type: { userId: 'user-1', type: 'organizer' } },
      update: {},
      create: { userId: 'user-1', type: 'organizer' },
    });
  });
});

describe('CommunitiesService permission checks', () => {
  it('assertFounder passes for an active Founder and rejects everyone else', async () => {
    const { service, prisma } = makeService();
    (prisma.membership.findUnique as jest.Mock).mockResolvedValue(
      activeMembership('founder'),
    );
    await expect(
      service.assertFounder('community-1', 'user-1'),
    ).resolves.toBeUndefined();

    (prisma.membership.findUnique as jest.Mock).mockResolvedValue(
      activeMembership('admin', ['manage_members']),
    );
    await expect(
      service.assertFounder('community-1', 'user-1'),
    ).rejects.toThrow(ForbiddenException);

    (prisma.membership.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(
      service.assertFounder('community-1', 'user-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('assertPermission/hasPermission — Founder holds every permission implicitly', async () => {
    const { service, prisma } = makeService();
    (prisma.membership.findUnique as jest.Mock).mockResolvedValue(
      activeMembership('founder'),
    );

    await expect(
      service.assertPermission('community-1', 'user-1', 'manage_news'),
    ).resolves.toBeUndefined();
    await expect(
      service.hasPermission('community-1', 'user-1', 'moderate_content'),
    ).resolves.toBe(true);
  });

  it('assertPermission/hasPermission — an Admin holds only their granted permissions', async () => {
    const { service, prisma } = makeService();
    (prisma.membership.findUnique as jest.Mock).mockResolvedValue(
      activeMembership('admin', ['manage_events']),
    );

    await expect(
      service.assertPermission('community-1', 'user-1', 'manage_events'),
    ).resolves.toBeUndefined();
    await expect(
      service.assertPermission('community-1', 'user-1', 'manage_polls'),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.hasPermission('community-1', 'user-1', 'manage_polls'),
    ).resolves.toBe(false);
  });

  it('assertPermission rejects a plain Member and a non-member', async () => {
    const { service, prisma } = makeService();
    (prisma.membership.findUnique as jest.Mock).mockResolvedValue(
      activeMembership('member'),
    );
    await expect(
      service.assertPermission('community-1', 'user-1', 'manage_members'),
    ).rejects.toThrow(ForbiddenException);

    (prisma.membership.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(
      service.assertPermission('community-1', 'user-1', 'manage_members'),
    ).rejects.toThrow(ForbiddenException);
  });

  it("assertAnyPermission holds if ANY of the caller's active memberships grants it", async () => {
    const { service, prisma } = makeService();
    (prisma.membership.findMany as jest.Mock).mockResolvedValue([
      activeMembership('admin', ['manage_events']),
      {
        ...activeMembership('admin', ['manage_news']),
        communityId: 'community-2',
      },
    ]);

    await expect(
      service.assertAnyPermission('user-1', 'manage_news'),
    ).resolves.toBeUndefined();
    await expect(
      service.assertAnyPermission('user-1', 'manage_polls'),
    ).rejects.toThrow(ForbiddenException);
  });
});

describe('CommunitiesService.setAdminPermissions / removeAdmin', () => {
  it('promotes an active Member to Admin with the given permissions (Founder-only)', async () => {
    const { service, prisma } = makeService();
    (prisma.membership.findUnique as jest.Mock)
      .mockResolvedValueOnce(activeMembership('founder')) // assertFounder
      .mockResolvedValueOnce({
        ...activeMembership('member'),
        userId: 'target-1',
      }); // target lookup
    (prisma.membership.update as jest.Mock).mockResolvedValue({});

    await service.setAdminPermissions(
      'community-1',
      'target-1',
      ['manage_events'],
      'user-1',
    );

    expect(prisma.membership.update).toHaveBeenCalledWith({
      where: { id: 'm1' },
      data: { role: 'admin', adminPermissions: ['manage_events'] },
    });
  });

  it('rejects a non-Founder trying to grant permissions', async () => {
    const { service, prisma } = makeService();
    (prisma.membership.findUnique as jest.Mock).mockResolvedValue(
      activeMembership('admin', ['manage_members']),
    );

    await expect(
      service.setAdminPermissions(
        'community-1',
        'target-1',
        ['manage_events'],
        'user-1',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it("rejects editing the Founder's own permissions via this path", async () => {
    const { service, prisma } = makeService();
    (prisma.membership.findUnique as jest.Mock).mockResolvedValue(
      activeMembership('founder'),
    );

    await expect(
      service.setAdminPermissions(
        'community-1',
        'user-1',
        ['manage_events'],
        'user-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects setAdminPermissions against a target with no active membership', async () => {
    const { service, prisma } = makeService();
    (prisma.membership.findUnique as jest.Mock)
      .mockResolvedValueOnce(activeMembership('founder'))
      .mockResolvedValueOnce(null);

    await expect(
      service.setAdminPermissions(
        'community-1',
        'target-1',
        ['manage_events'],
        'user-1',
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('removeAdmin demotes an Admin back to Member and clears their permissions', async () => {
    const { service, prisma } = makeService();
    (prisma.membership.findUnique as jest.Mock)
      .mockResolvedValueOnce(activeMembership('founder'))
      .mockResolvedValueOnce({
        ...activeMembership('admin', ['manage_events']),
        userId: 'target-1',
      });
    (prisma.membership.update as jest.Mock).mockResolvedValue({});

    await service.removeAdmin('community-1', 'target-1', 'user-1');

    expect(prisma.membership.update).toHaveBeenCalledWith({
      where: { id: 'm1' },
      data: { role: 'member', adminPermissions: [] },
    });
  });

  it('removeAdmin 404s against a target who is not currently an active Admin', async () => {
    const { service, prisma } = makeService();
    (prisma.membership.findUnique as jest.Mock)
      .mockResolvedValueOnce(activeMembership('founder'))
      .mockResolvedValueOnce({
        ...activeMembership('member'),
        userId: 'target-1',
      });

    await expect(
      service.removeAdmin('community-1', 'target-1', 'user-1'),
    ).rejects.toThrow(NotFoundException);
  });
});
