import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Comment } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { EngagementNotifierService } from './engagement-notifier.service';

/**
 * Phase 4 (Comment/Like rules) — render-ready DTO for one comment. Author
 * name/initials/tone are resolved server-side (same "flat, resolved DTO"
 * convention as ActivityCardData) so the frontend never re-joins User
 * itself. `canEdit`/`canDelete` are computed here too — the exact same
 * authorization check the edit/delete endpoints themselves enforce — so
 * the frontend never re-derives "am I the card owner / a community admin"
 * logic of its own; it just renders what the server already decided.
 */
export interface CommentDto {
  id: string;
  authorId: string;
  authorName: string;
  authorInitials: string;
  authorTone: string;
  authorAvatarUrl: string | null;
  content: string | null; // null when deleted — render the placeholder
  deleted: boolean;
  createdAt: string;
  editedAt: string | null;
  canEdit: boolean;
  canDelete: boolean;
}

type CommentWithAuthor = Comment & {
  author: {
    id: string;
    name: string;
    initials: string;
    tone: string;
    avatarUrl: string | null;
  };
};

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    private readonly notifier: EngagementNotifierService,
  ) {}

  private async assertActivityExists(activityId: string): Promise<void> {
    const exists = await this.prisma.activity.findUnique({
      where: { id: activityId },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('Activity not found');
  }

  private async findOrThrow(commentId: string): Promise<CommentWithAuthor> {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            initials: true,
            tone: true,
            avatarUrl: true,
          },
        },
      },
    });
    if (!comment) throw new NotFoundException('Comment not found');
    return comment;
  }

  /**
   * "Community admin" — an active `manager` Membership on the Activity's
   * own community, the exact role-gate check already used elsewhere for
   * organizer/manager actions (see communities.service.ts,
   * users/me-aggregates.service.ts's getMyManagedCommunities). An
   * Activity with no communityId (a personal/friendly card) has no
   * community admin at all.
   */
  private async isCommunityAdmin(
    communityId: string | null,
    userId: string,
  ): Promise<boolean> {
    if (!communityId) return false;
    const membership = await this.prisma.membership.findFirst({
      where: { communityId, userId, status: 'active', role: 'manager' },
      select: { id: true },
    });
    return membership != null;
  }

  private toDto(
    comment: CommentWithAuthor,
    perms: { canEdit: boolean; canDelete: boolean },
  ): CommentDto {
    const deleted = comment.deletedAt != null;
    return {
      id: comment.id,
      authorId: comment.authorId,
      authorName: comment.author.name,
      authorInitials: comment.author.initials,
      authorTone: comment.author.tone,
      authorAvatarUrl: comment.author.avatarUrl,
      content: deleted ? null : comment.content,
      deleted,
      createdAt: comment.createdAt.toISOString(),
      editedAt: comment.editedAt ? comment.editedAt.toISOString() : null,
      canEdit: !deleted && perms.canEdit,
      canDelete: !deleted && perms.canDelete,
    };
  }

  /**
   * Soft-deleted comments are returned, not filtered out — rendered as a
   * "[deleted]" placeholder client-side (content: null, deleted: true).
   * Keeps the thread's shape/ordering stable rather than having rows
   * silently vanish out from under an open thread.
   */
  async list(activityId: string, viewerUserId: string): Promise<CommentDto[]> {
    const activity = await this.prisma.activity.findUnique({
      where: { id: activityId },
      select: { communityId: true },
    });
    if (!activity) throw new NotFoundException('Activity not found');

    const [comments, ownerUserIds, viewerIsAdmin] = await Promise.all([
      this.prisma.comment.findMany({
        where: { activityId },
        orderBy: { createdAt: 'asc' },
        include: {
          author: {
            select: {
              id: true,
              name: true,
              initials: true,
              tone: true,
              avatarUrl: true,
            },
          },
        },
      }),
      this.activity.getParticipantUserIds(activityId),
      this.isCommunityAdmin(activity.communityId, viewerUserId),
    ]);

    const viewerIsOwner = ownerUserIds.includes(viewerUserId);
    return comments.map((c) =>
      this.toDto(c, {
        canEdit: c.authorId === viewerUserId,
        canDelete:
          c.authorId === viewerUserId || viewerIsOwner || viewerIsAdmin,
      }),
    );
  }

  async create(
    activityId: string,
    userId: string,
    content: string,
  ): Promise<CommentDto> {
    await this.assertActivityExists(activityId);
    const created = await this.prisma.comment.create({
      data: { activityId, authorId: userId, content },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            initials: true,
            tone: true,
            avatarUrl: true,
          },
        },
      },
    });

    await this.notifier.notifyCardEngagement(
      activityId,
      userId,
      'notif_comment_new',
      {
        activityId,
        commentId: created.id,
        authorId: userId,
      },
    );

    // The author can always edit/delete their own fresh comment.
    return this.toDto(created, { canEdit: true, canDelete: true });
  }

  async editComment(
    commentId: string,
    userId: string,
    newContent: string,
  ): Promise<CommentDto> {
    const comment = await this.findOrThrow(commentId);
    if (comment.deletedAt) {
      throw new NotFoundException('Comment not found');
    }
    if (comment.authorId !== userId) {
      throw new ForbiddenException('Only the author can edit this comment');
    }
    const updated = await this.prisma.comment.update({
      where: { id: commentId },
      data: { content: newContent, editedAt: new Date() },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            initials: true,
            tone: true,
            avatarUrl: true,
          },
        },
      },
    });
    return this.toDto(updated, { canEdit: true, canDelete: true });
  }

  /**
   * Authorization matrix (CLAUDE.md Business Rules): the author can edit
   * OR delete their own comment; the card's owner(s) (the participant(s)
   * the underlying Activity represents — see
   * ActivityService.getParticipantUserIds) and a community admin (active
   * `manager` Membership on the Activity's community) can only DELETE
   * someone else's comment, never edit it. Soft delete only — never a
   * hard `prisma.comment.delete`, matching this codebase's standing
   * "never hard-delete user content" convention (see AccountDeletionService
   * for the same pattern applied to User rows).
   */
  async deleteComment(commentId: string, userId: string): Promise<CommentDto> {
    const comment = await this.findOrThrow(commentId);
    if (comment.deletedAt) {
      // Idempotent — deleting an already-deleted comment is a no-op, not
      // an error (the comment's own author/owner/admin set hasn't
      // changed, so re-checking permission on it is pointless).
      return this.toDto(comment, { canEdit: false, canDelete: false });
    }

    const activity = comment.activityId
      ? await this.prisma.activity.findUnique({
          where: { id: comment.activityId },
          select: { communityId: true },
        })
      : null;

    const isAuthor = comment.authorId === userId;
    const [ownerUserIds, isCommunityAdmin] = await Promise.all([
      comment.activityId
        ? this.activity.getParticipantUserIds(comment.activityId)
        : Promise.resolve([]),
      this.isCommunityAdmin(activity?.communityId ?? null, userId),
    ]);
    const isCardOwner = ownerUserIds.includes(userId);

    if (!isAuthor && !isCardOwner && !isCommunityAdmin) {
      throw new ForbiddenException(
        'You do not have permission to delete this comment',
      );
    }

    const deleted = await this.prisma.comment.update({
      where: { id: commentId },
      data: { deletedAt: new Date(), deletedBy: userId },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            initials: true,
            tone: true,
            avatarUrl: true,
          },
        },
      },
    });
    return this.toDto(deleted, { canEdit: false, canDelete: false });
  }
}
