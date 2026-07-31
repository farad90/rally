import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { EngagementNotifierService } from './engagement-notifier.service';
import { CommentsService } from './comments.service';

const author = {
  id: 'user-author',
  name: 'Author Name',
  initials: 'AN',
  tone: 'a1',
  avatarUrl: null,
};

function makeComment(overrides: Record<string, unknown> = {}) {
  return {
    id: 'comment-1',
    authorId: 'user-author',
    activityId: 'EVT-1',
    externalMatchId: null,
    content: 'hello',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    editedAt: null,
    deletedAt: null,
    deletedBy: null,
    author,
    ...overrides,
  };
}

function makeService(
  overrides: {
    prismaOverrides?: Record<string, unknown>;
    ownerUserIds?: string[];
    isAdmin?: boolean;
  } = {},
) {
  const prisma = {
    activity: {
      findUnique: jest.fn().mockResolvedValue({ communityId: 'community-1' }),
    },
    comment: {
      findUnique: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      update: jest.fn(),
    },
    membership: {
      findFirst: jest
        .fn()
        .mockResolvedValue(overrides.isAdmin ? { id: 'm1' } : null),
    },
    ...overrides.prismaOverrides,
  } as unknown as PrismaService;

  const activity = {
    getParticipantUserIds: jest
      .fn()
      .mockResolvedValue(overrides.ownerUserIds ?? []),
  } as unknown as ActivityService;

  const notifier = {
    notifyCardEngagement: jest.fn().mockResolvedValue(undefined),
  } as unknown as EngagementNotifierService;

  return {
    service: new CommentsService(prisma, activity, notifier),
    prisma,
    activity,
    notifier,
  };
}

describe('CommentsService.editComment', () => {
  it('lets the author edit their own comment', async () => {
    const { service, prisma } = makeService();
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(makeComment());
    (prisma.comment.update as jest.Mock).mockResolvedValue(
      makeComment({ content: 'edited', editedAt: new Date() }),
    );

    const result = await service.editComment(
      'comment-1',
      'user-author',
      'edited',
    );

    expect(result.content).toBe('edited');
    expect(result.canEdit).toBe(true);
  });

  it('forbids anyone but the author from editing — even the card owner', async () => {
    const { service, prisma } = makeService({ ownerUserIds: ['user-owner'] });
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(makeComment());

    await expect(
      service.editComment('comment-1', 'user-owner', 'edited'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('throws NotFoundException when editing an already-deleted comment', async () => {
    const { service, prisma } = makeService();
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(
      makeComment({ deletedAt: new Date(), deletedBy: 'user-author' }),
    );

    await expect(
      service.editComment('comment-1', 'user-author', 'edited'),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('CommentsService.deleteComment — authorization matrix', () => {
  it('the author can delete their own comment', async () => {
    const { service, prisma } = makeService();
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(makeComment());
    (prisma.comment.update as jest.Mock).mockResolvedValue(
      makeComment({ deletedAt: new Date(), deletedBy: 'user-author' }),
    );

    const result = await service.deleteComment('comment-1', 'user-author');
    expect(result.deleted).toBe(true);
  });

  it("the card owner can delete someone else's comment", async () => {
    const { service, prisma } = makeService({ ownerUserIds: ['user-owner'] });
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(makeComment());
    (prisma.comment.update as jest.Mock).mockResolvedValue(
      makeComment({ deletedAt: new Date(), deletedBy: 'user-owner' }),
    );

    const result = await service.deleteComment('comment-1', 'user-owner');
    expect(result.deleted).toBe(true);
    expect(prisma.comment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ deletedBy: 'user-owner' }),
      }),
    );
  });

  it("a community admin (active manager Membership) can delete someone else's comment", async () => {
    const { service, prisma } = makeService({ isAdmin: true });
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(makeComment());
    (prisma.comment.update as jest.Mock).mockResolvedValue(
      makeComment({ deletedAt: new Date(), deletedBy: 'user-admin' }),
    );

    const result = await service.deleteComment('comment-1', 'user-admin');
    expect(result.deleted).toBe(true);
  });

  it('a stranger — not the author, not the card owner, not an admin — cannot delete', async () => {
    const { service, prisma } = makeService();
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(makeComment());

    await expect(
      service.deleteComment('comment-1', 'user-stranger'),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.comment.update).not.toHaveBeenCalled();
  });

  it('deleting an already-deleted comment is an idempotent no-op, not an error', async () => {
    const { service, prisma } = makeService();
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(
      makeComment({ deletedAt: new Date(), deletedBy: 'user-author' }),
    );

    const result = await service.deleteComment('comment-1', 'user-stranger');
    expect(result.deleted).toBe(true);
    expect(prisma.comment.update).not.toHaveBeenCalled();
  });
});

describe('CommentsService.create — notification fan-out', () => {
  it('fans out via EngagementNotifierService, not a parallel notify path', async () => {
    const { service, prisma, notifier } = makeService();
    (prisma.activity.findUnique as jest.Mock).mockResolvedValue({
      id: 'EVT-1',
    });
    (prisma.comment.create as jest.Mock).mockResolvedValue(makeComment());

    await service.create('EVT-1', 'user-author', 'hello');

    expect(notifier.notifyCardEngagement).toHaveBeenCalledWith(
      'EVT-1',
      'user-author',
      'notif_comment_new',
      expect.objectContaining({ activityId: 'EVT-1' }),
    );
  });
});
