import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EngagementNotifierService } from './engagement-notifier.service';

export interface CommentLikeSummary {
  count: number;
  likedByMe: boolean;
}

/**
 * Instagram-style comments rebuild — comment-level likes, a sibling to
 * LikesService (Activity-level), not a repurposing of it. Same
 * idempotent-on-conflict shape (a P2002 on the unique (userId, commentId)
 * index is swallowed, not surfaced), same "only notify on the row that
 * actually got created" rule.
 */
@Injectable()
export class CommentLikesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: EngagementNotifierService,
  ) {}

  private async assertCommentExists(
    commentId: string,
  ): Promise<{ authorId: string }> {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: { authorId: true, deletedAt: true },
    });
    if (!comment || comment.deletedAt)
      throw new NotFoundException('Comment not found');
    return comment;
  }

  async summary(
    commentId: string,
    userId: string,
  ): Promise<CommentLikeSummary> {
    const [count, mine] = await Promise.all([
      this.prisma.commentLike.count({ where: { commentId } }),
      this.prisma.commentLike.findUnique({
        where: { userId_commentId: { userId, commentId } },
        select: { id: true },
      }),
    ]);
    return { count, likedByMe: mine != null };
  }

  async like(commentId: string, userId: string): Promise<CommentLikeSummary> {
    const comment = await this.assertCommentExists(commentId);
    let created = true;
    try {
      await this.prisma.commentLike.create({ data: { commentId, userId } });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        created = false;
      } else {
        throw err;
      }
    }
    if (created) {
      await this.notifier.notifyUsers(
        [comment.authorId],
        userId,
        'notif_comment_like_new',
        {
          commentId,
          actorId: userId,
        },
      );
    }
    return this.summary(commentId, userId);
  }

  async unlike(commentId: string, userId: string): Promise<CommentLikeSummary> {
    await this.assertCommentExists(commentId);
    await this.prisma.commentLike.deleteMany({ where: { commentId, userId } });
    return this.summary(commentId, userId);
  }
}
