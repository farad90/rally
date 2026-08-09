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
    parentCommentId: null,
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
      groupBy: jest.fn().mockResolvedValue([]),
    },
    commentLike: {
      groupBy: jest.fn().mockResolvedValue([]),
      findMany: jest.fn().mockResolvedValue([]),
    },
    user: {
      findMany: jest.fn().mockResolvedValue([]),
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
    notifyUsers: jest.fn().mockResolvedValue(undefined),
  } as unknown as EngagementNotifierService;

  // Phase 2 (Community Founder/Admin permissions) — isCommunityAdmin now
  // delegates to CommunitiesService.hasPermission instead of its own
  // inline Prisma query; `overrides.isAdmin` drives this mock the same
  // way it used to drive the (now-unused-by-isCommunityAdmin, kept for
  // any other test that reads it directly) prisma.membership mock above.
  const communities = {
    hasPermission: jest.fn().mockResolvedValue(overrides.isAdmin ?? false),
  };

  return {
    service: new CommentsService(
      prisma,
      activity,
      notifier,
      communities as never,
    ),
    prisma,
    activity,
    notifier,
    communities,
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
      expect.any(Set),
    );
  });

  it('a genuine reply notifies the parent comment author via notif_comment_reply_new, and excludes them from the generic notify', async () => {
    const { service, prisma, notifier } = makeService();
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(
      makeComment({
        id: 'top-1',
        authorId: 'user-parent-author',
        parentCommentId: null,
      }),
    );
    (prisma.comment.create as jest.Mock).mockResolvedValue(
      makeComment({
        id: 'reply-1',
        authorId: 'user-replier',
        parentCommentId: 'top-1',
      }),
    );

    await service.create('EVT-1', 'user-replier', 'a reply', 'top-1');

    expect(notifier.notifyUsers).toHaveBeenCalledWith(
      ['user-parent-author'],
      'user-replier',
      'notif_comment_reply_new',
      expect.objectContaining({ parentCommentId: 'top-1' }),
    );
    const exclude = (notifier.notifyCardEngagement as jest.Mock).mock
      .calls[0][4] as Set<string>;
    expect(exclude.has('user-parent-author')).toBe(true);
  });

  it('replying to your own comment still calls notifyUsers with yourself as both actor and recipient — the actual self-notify guard lives inside notifyUsers itself (see engagement-notifier.service.spec.ts), not here', async () => {
    const { service, prisma, notifier } = makeService();
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(
      makeComment({
        id: 'top-1',
        authorId: 'user-author',
        parentCommentId: null,
      }),
    );
    (prisma.comment.create as jest.Mock).mockResolvedValue(
      makeComment({
        id: 'reply-1',
        authorId: 'user-author',
        parentCommentId: 'top-1',
      }),
    );

    await service.create('EVT-1', 'user-author', 'replying to myself', 'top-1');

    expect(notifier.notifyUsers).toHaveBeenCalledWith(
      ['user-author'],
      'user-author',
      'notif_comment_reply_new',
      expect.anything(),
    );
  });
});

describe('CommentsService.create — @mentions', () => {
  it('re-validates mentioned ids against real users, drops self-mentions, and notifies each real mention once', async () => {
    const { service, prisma, notifier } = makeService();
    (prisma.comment.create as jest.Mock).mockResolvedValue(
      makeComment({ mentionedUserIds: ['user-real'] }),
    );
    (prisma.user.findMany as jest.Mock).mockResolvedValue([
      { id: 'user-real' },
    ]);

    await service.create(
      'EVT-1',
      'user-author',
      'hi @[user-real] and @[user-fake] and @[user-author]',
      undefined,
      ['user-real', 'user-fake', 'user-author'],
    );

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['user-real', 'user-fake'] } },
      }),
    );
    expect(prisma.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ mentionedUserIds: ['user-real'] }),
      }),
    );
    expect(notifier.notifyUsers).toHaveBeenCalledWith(
      ['user-real'],
      'user-author',
      'notif_comment_mention',
      expect.objectContaining({ commentId: 'comment-1' }),
    );
  });

  it('a mentioned user who is also the parent comment author is only notified once (the mention takes priority)', async () => {
    const { service, prisma, notifier } = makeService();
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(
      makeComment({
        id: 'top-1',
        authorId: 'user-mentioned',
        parentCommentId: null,
      }),
    );
    (prisma.comment.create as jest.Mock).mockResolvedValue(
      makeComment({
        id: 'reply-1',
        parentCommentId: 'top-1',
        mentionedUserIds: ['user-mentioned'],
      }),
    );
    (prisma.user.findMany as jest.Mock).mockResolvedValue([
      { id: 'user-mentioned' },
    ]);

    await service.create('EVT-1', 'user-author', '@[user-mentioned]', 'top-1', [
      'user-mentioned',
    ]);

    expect(notifier.notifyUsers).toHaveBeenCalledTimes(1);
    expect(notifier.notifyUsers).toHaveBeenCalledWith(
      ['user-mentioned'],
      'user-author',
      'notif_comment_mention',
      expect.anything(),
    );
  });
});

describe('CommentsService.create — threaded replies (§14.6, one level only)', () => {
  it('a reply to a top-level comment attaches directly', async () => {
    const { service, prisma } = makeService();
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(
      makeComment({ id: 'top-1', parentCommentId: null }),
    );
    (prisma.comment.create as jest.Mock).mockResolvedValue(
      makeComment({ id: 'reply-1', parentCommentId: 'top-1' }),
    );

    const result = await service.create(
      'EVT-1',
      'user-author',
      'a reply',
      'top-1',
    );

    expect(prisma.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ parentCommentId: 'top-1' }),
      }),
    );
    expect(result.parentCommentId).toBe('top-1');
  });

  it('a reply to a reply is redirected to the original top-level comment, never to the reply itself', async () => {
    const { service, prisma } = makeService();
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(
      makeComment({ id: 'reply-1', parentCommentId: 'top-1' }),
    );
    (prisma.comment.create as jest.Mock).mockResolvedValue(
      makeComment({ id: 'reply-2', parentCommentId: 'top-1' }),
    );

    await service.create('EVT-1', 'user-author', 'reply to a reply', 'reply-1');

    expect(prisma.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ parentCommentId: 'top-1' }),
      }),
    );
  });

  it('rejects replying to a comment on a different activity', async () => {
    const { service, prisma } = makeService();
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(
      makeComment({ id: 'top-1', activityId: 'EVT-2', parentCommentId: null }),
    );

    await expect(
      service.create('EVT-1', 'user-author', 'a reply', 'top-1'),
    ).rejects.toThrow(NotFoundException);
    expect(prisma.comment.create).not.toHaveBeenCalled();
  });

  it('rejects replying to a comment that does not exist', async () => {
    const { service, prisma } = makeService();
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(null);

    await expect(
      service.create('EVT-1', 'user-author', 'a reply', 'missing'),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('CommentsService.listTopLevel — Instagram-style comments rebuild', () => {
  it('fetches only top-level comments (parentCommentId: null) and reports likesCount/likedByMe/repliesCount', async () => {
    const { service, prisma } = makeService();
    (prisma.comment.findMany as jest.Mock).mockResolvedValue([
      makeComment({ id: 'top-1' }),
      makeComment({ id: 'top-2' }),
    ]);
    (prisma.commentLike.groupBy as jest.Mock).mockResolvedValue([
      { commentId: 'top-1', _count: { commentId: 3 } },
    ]);
    (prisma.commentLike.findMany as jest.Mock).mockResolvedValue([
      { commentId: 'top-1' },
    ]);
    (prisma.comment.groupBy as jest.Mock).mockResolvedValue([
      { parentCommentId: 'top-1', _count: { parentCommentId: 2 } },
    ]);

    const page = await service.listTopLevel('EVT-1', 'user-author', {
      limit: 20,
    });

    expect(prisma.comment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ parentCommentId: null }),
      }),
    );
    expect(page.items[0]).toMatchObject({
      id: 'top-1',
      likesCount: 3,
      likedByMe: true,
      repliesCount: 2,
    });
    expect(page.items[1]).toMatchObject({
      id: 'top-2',
      likesCount: 0,
      likedByMe: false,
      repliesCount: 0,
    });
    expect(page.nextBefore).toBeNull();
  });

  it('reports nextBefore when more than `limit` rows exist', async () => {
    const { service, prisma } = makeService();
    (prisma.comment.findMany as jest.Mock).mockResolvedValue([
      makeComment({ id: 'top-1', createdAt: new Date('2026-01-03T00:00:00Z') }),
      makeComment({ id: 'top-2', createdAt: new Date('2026-01-02T00:00:00Z') }),
      makeComment({ id: 'top-3', createdAt: new Date('2026-01-01T00:00:00Z') }),
    ]);

    const page = await service.listTopLevel('EVT-1', 'user-author', {
      limit: 2,
    });

    expect(page.items).toHaveLength(2);
    expect(page.nextBefore).toBe('2026-01-02T00:00:00.000Z');
  });
});

describe('CommentsService.listReplies', () => {
  it('returns all replies to a top-level comment, oldest first, unpaginated', async () => {
    const { service, prisma } = makeService();
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue({
      activityId: 'EVT-1',
    });
    (prisma.comment.findMany as jest.Mock).mockResolvedValue([
      makeComment({ id: 'reply-1', parentCommentId: 'top-1' }),
      makeComment({ id: 'reply-2', parentCommentId: 'top-1' }),
    ]);

    const replies = await service.listReplies('top-1', 'user-author');

    expect(prisma.comment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { parentCommentId: 'top-1' },
        orderBy: { createdAt: 'asc' },
      }),
    );
    expect(replies.map((r) => r.id)).toEqual(['reply-1', 'reply-2']);
  });

  it('throws NotFoundException for a comment that is not itself a real top-level comment', async () => {
    const { service, prisma } = makeService();
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(null);

    await expect(service.listReplies('missing', 'user-author')).rejects.toThrow(
      NotFoundException,
    );
  });
});
