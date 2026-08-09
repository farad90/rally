import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EngagementNotifierService } from './engagement-notifier.service';
import { CommentLikesService } from './comment-likes.service';

function makeService() {
  const prisma = {
    comment: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ authorId: 'user-author', deletedAt: null }),
    },
    commentLike: {
      count: jest.fn().mockResolvedValue(0),
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({}),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  } as unknown as PrismaService;

  const notifier = {
    notifyUsers: jest.fn().mockResolvedValue(undefined),
  } as unknown as EngagementNotifierService;

  return {
    service: new CommentLikesService(prisma, notifier),
    prisma,
    notifier,
  };
}

describe('CommentLikesService.like', () => {
  it('creates a like and notifies the comment author', async () => {
    const { service, prisma, notifier } = makeService();
    (prisma.commentLike.count as jest.Mock).mockResolvedValue(1);
    (prisma.commentLike.findUnique as jest.Mock).mockResolvedValue({
      id: 'cl-1',
    });

    const result = await service.like('comment-1', 'user-liker');

    expect(prisma.commentLike.create).toHaveBeenCalledWith({
      data: { commentId: 'comment-1', userId: 'user-liker' },
    });
    expect(notifier.notifyUsers).toHaveBeenCalledWith(
      ['user-author'],
      'user-liker',
      'notif_comment_like_new',
      expect.objectContaining({ commentId: 'comment-1' }),
    );
    expect(result).toEqual({ count: 1, likedByMe: true });
  });

  it('is idempotent — a duplicate like (P2002) is swallowed and does not re-notify', async () => {
    const { service, prisma, notifier } = makeService();
    const p2002 = new Prisma.PrismaClientKnownRequestError('duplicate', {
      code: 'P2002',
      clientVersion: 'test',
    });
    (prisma.commentLike.create as jest.Mock).mockRejectedValue(p2002);
    (prisma.commentLike.count as jest.Mock).mockResolvedValue(1);
    (prisma.commentLike.findUnique as jest.Mock).mockResolvedValue({
      id: 'cl-1',
    });

    const result = await service.like('comment-1', 'user-liker');

    expect(result).toEqual({ count: 1, likedByMe: true });
    expect(notifier.notifyUsers).not.toHaveBeenCalled();
  });

  it('liking your own comment never self-notifies (delegated to notifyUsers own guard)', async () => {
    const { service, prisma, notifier } = makeService();
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue({
      authorId: 'user-author',
      deletedAt: null,
    });

    await service.like('comment-1', 'user-author');

    expect(notifier.notifyUsers).toHaveBeenCalledWith(
      ['user-author'],
      'user-author',
      'notif_comment_like_new',
      expect.anything(),
    );
  });

  it('throws NotFoundException for a deleted or missing comment', async () => {
    const { service, prisma } = makeService();
    (prisma.comment.findUnique as jest.Mock).mockResolvedValue(null);

    await expect(service.like('missing', 'user-liker')).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('CommentLikesService.unlike', () => {
  it('removes the like and returns the updated summary', async () => {
    const { service, prisma } = makeService();
    (prisma.commentLike.count as jest.Mock).mockResolvedValue(0);

    const result = await service.unlike('comment-1', 'user-liker');

    expect(prisma.commentLike.deleteMany).toHaveBeenCalledWith({
      where: { commentId: 'comment-1', userId: 'user-liker' },
    });
    expect(result).toEqual({ count: 0, likedByMe: false });
  });
});
