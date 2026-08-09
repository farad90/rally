import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Comment } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { EngagementNotifierService } from './engagement-notifier.service';
import { CommunitiesService } from '../communities/communities.service';

const DEFAULT_COMMENTS_LIMIT = 20;
const MAX_COMMENTS_LIMIT = 50;

// Instagram-style comments rebuild — resolved-current mention data for
// rendering. `content` stores a stable `@[userId]` token (see
// tokenizeMentions' own doc comment below) rather than a baked-in name,
// specifically so a comment renders the mentioned user's CURRENT display
// name even if they've since renamed themselves — the frontend replaces
// each token with the matching entry here, live, at render time.
export interface MentionRef {
  userId: string;
  name: string;
  username: string;
  initials: string;
  tone: string;
  avatarUrl: string | null;
}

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
  authorUsername: string;
  authorInitials: string;
  authorTone: string;
  authorAvatarUrl: string | null;
  content: string | null; // null when deleted — render the placeholder
  deleted: boolean;
  createdAt: string;
  editedAt: string | null;
  canEdit: boolean;
  canDelete: boolean;
  // v1 §14.6 — null on a top-level comment, otherwise the top-level
  // comment this is a reply to (never another reply — see `create`).
  parentCommentId: string | null;
  // Instagram-style comments rebuild.
  likesCount: number;
  likedByMe: boolean;
  // Only ever populated for a TOP-LEVEL comment (replies don't have their
  // own replies, by construction) — how many replies exist, so the
  // frontend can render "View N replies" without a separate round trip.
  repliesCount: number;
  mentions: MentionRef[];
}

export interface CommentsPage {
  items: CommentDto[];
  nextBefore: string | null;
}

type CommentWithAuthor = Comment & {
  author: {
    id: string;
    name: string;
    username: string;
    initials: string;
    tone: string;
    avatarUrl: string | null;
  };
};

const AUTHOR_SELECT = {
  id: true,
  name: true,
  username: true,
  initials: true,
  tone: true,
  avatarUrl: true,
} as const;

/**
 * Instagram-style comments rebuild — `content` never bakes a mentioned
 * user's display name directly into the stored text (a renamed user would
 * otherwise leave every past comment showing their stale old name
 * forever). Instead each mention is written as the literal token
 * `@[userId]`. The composer shows the user a normal "@Ali " while typing
 * (see the frontend's own tokenize/detokenize helpers) and converts back
 * to this canonical token form right before submit — this function is
 * that conversion, run server-side too so a client can never bypass it by
 * sending raw text with a real name baked in instead of a token.
 * Deliberately NOT a rich-text/atomic-range editor — see CLAUDE.md's own
 * "don't build a bigger abstraction than the task needs" convention; a
 * plain token in plain text is enough for a single-line-ish comment.
 */
function extractMentionTokens(content: string): string[] {
  const matches = content.matchAll(/@\[([a-zA-Z0-9_-]+)\]/g);
  return [...new Set([...matches].map((m) => m[1]))];
}

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    private readonly notifier: EngagementNotifierService,
    private readonly communities: CommunitiesService,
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
      include: { author: { select: AUTHOR_SELECT } },
    });
    if (!comment) throw new NotFoundException('Comment not found');
    return comment;
  }

  /**
   * "Community admin" for content-moderation purposes — Phase 2 (Community
   * Founder/Admin permissions) moved the actual check into
   * `CommunitiesService.hasPermission` (the single source of truth every
   * permission check in this codebase now defers to, never reimplemented
   * inline) rather than this file's own duplicated inline query. Holds if
   * the caller is this community's Founder, or an Admin with the
   * `moderate_content` permission. An Activity with no communityId (a
   * personal/friendly card) has no community admin at all.
   */
  private async isCommunityAdmin(
    communityId: string | null,
    userId: string,
  ): Promise<boolean> {
    if (!communityId) return false;
    return this.communities.hasPermission(
      communityId,
      userId,
      'moderate_content',
    );
  }

  /** Resolves the current display data for a batch of mentioned userIds
   *  at once (never N+1) — reused by every DTO-building path below. */
  private async resolveMentions(
    userIds: string[],
  ): Promise<Map<string, MentionRef>> {
    if (userIds.length === 0) return new Map();
    const users = await this.prisma.user.findMany({
      where: { id: { in: userIds } },
      select: AUTHOR_SELECT,
    });
    return new Map(users.map((u) => [u.id, { userId: u.id, ...u }]));
  }

  private toDto(
    comment: CommentWithAuthor,
    perms: { canEdit: boolean; canDelete: boolean },
    counts: { likesCount: number; likedByMe: boolean; repliesCount: number },
    mentionsById: Map<string, MentionRef>,
  ): CommentDto {
    const deleted = comment.deletedAt != null;
    const mentionIds = deleted ? [] : extractMentionTokens(comment.content);
    return {
      id: comment.id,
      authorId: comment.authorId,
      authorName: comment.author.name,
      authorUsername: comment.author.username,
      authorInitials: comment.author.initials,
      authorTone: comment.author.tone,
      authorAvatarUrl: comment.author.avatarUrl,
      content: deleted ? null : comment.content,
      deleted,
      createdAt: comment.createdAt.toISOString(),
      editedAt: comment.editedAt ? comment.editedAt.toISOString() : null,
      canEdit: !deleted && perms.canEdit,
      canDelete: !deleted && perms.canDelete,
      parentCommentId: comment.parentCommentId,
      likesCount: counts.likesCount,
      likedByMe: counts.likedByMe,
      repliesCount: counts.repliesCount,
      mentions: mentionIds
        .map((id) => mentionsById.get(id))
        .filter((m): m is MentionRef => m != null),
    };
  }

  /**
   * Builds every comment's DTO for a batch (one page, or one comment's
   * reply set) in a fixed number of queries regardless of batch size —
   * likes/repliesCount/mentions are all fetched once for the whole batch,
   * never per-row.
   */
  private async toDtos(
    comments: CommentWithAuthor[],
    viewerUserId: string,
    ownerUserIds: string[],
    viewerIsAdmin: boolean,
  ): Promise<CommentDto[]> {
    if (comments.length === 0) return [];
    const ids = comments.map((c) => c.id);
    const allMentionIds = [
      ...new Set(comments.flatMap((c) => extractMentionTokens(c.content))),
    ];

    const [likeCounts, myLikes, replyCounts, mentionsById] = await Promise.all([
      this.prisma.commentLike.groupBy({
        by: ['commentId'],
        where: { commentId: { in: ids } },
        _count: { commentId: true },
      }),
      this.prisma.commentLike.findMany({
        where: { commentId: { in: ids }, userId: viewerUserId },
        select: { commentId: true },
      }),
      this.prisma.comment.groupBy({
        by: ['parentCommentId'],
        where: { parentCommentId: { in: ids } },
        _count: { parentCommentId: true },
      }),
      this.resolveMentions(allMentionIds),
    ]);

    const likeCountById = new Map<string, number>(
      likeCounts.map((r) => [r.commentId, r._count.commentId]),
    );
    const myLikedIds = new Set(myLikes.map((r) => r.commentId));
    const replyCountById = new Map<string, number>(
      replyCounts.map((r) => [
        r.parentCommentId as string,
        r._count.parentCommentId,
      ]),
    );

    return comments.map((c) =>
      this.toDto(
        c,
        {
          canEdit: c.authorId === viewerUserId,
          canDelete:
            c.authorId === viewerUserId ||
            ownerUserIds.includes(viewerUserId) ||
            viewerIsAdmin,
        },
        {
          likesCount: likeCountById.get(c.id) ?? 0,
          likedByMe: myLikedIds.has(c.id),
          repliesCount: replyCountById.get(c.id) ?? 0,
        },
        mentionsById,
      ),
    );
  }

  /**
   * Instagram-style comments rebuild — top-level comments only
   * (parentCommentId: null), newest-first, cursor-paginated the same
   * before/limit + nextBefore convention every other list endpoint in
   * this app already uses (ActivityController.listFeed,
   * MessagesService.listMessages, LikesService.listLikers). Replies are
   * fetched on demand via listReplies below, never eagerly here — a
   * page of 20 top-level comments should never silently balloon into
   * hundreds of rows because a few of them have long reply threads.
   */
  async listTopLevel(
    activityId: string,
    viewerUserId: string,
    opts: { before?: Date; limit: number },
  ): Promise<CommentsPage> {
    const activity = await this.prisma.activity.findUnique({
      where: { id: activityId },
      select: { communityId: true },
    });
    if (!activity) throw new NotFoundException('Activity not found');

    const [rows, ownerUserIds, viewerIsAdmin] = await Promise.all([
      this.prisma.comment.findMany({
        where: {
          activityId,
          parentCommentId: null,
          ...(opts.before ? { createdAt: { lt: opts.before } } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: opts.limit + 1,
        include: { author: { select: AUTHOR_SELECT } },
      }),
      this.activity.getParticipantUserIds(activityId),
      this.isCommunityAdmin(activity.communityId, viewerUserId),
    ]);

    const hasMore = rows.length > opts.limit;
    const page = hasMore ? rows.slice(0, opts.limit) : rows;
    const items = await this.toDtos(
      page,
      viewerUserId,
      ownerUserIds,
      viewerIsAdmin,
    );

    return {
      items,
      nextBefore: hasMore
        ? page[page.length - 1].createdAt.toISOString()
        : null,
    };
  }

  /**
   * All replies to one top-level comment, oldest-first (natural reading
   * order within an already-expanded thread) — not paginated. A reply
   * thread is a bounded, small set by construction (one level only,
   * §14.6), the same reasoning this app already applies to e.g. a
   * ladder's Rankings list not needing pagination.
   */
  async listReplies(
    topLevelCommentId: string,
    viewerUserId: string,
  ): Promise<CommentDto[]> {
    const parent = await this.prisma.comment.findUnique({
      where: { id: topLevelCommentId },
      select: { activityId: true },
    });
    if (!parent || !parent.activityId) {
      throw new NotFoundException('Comment not found');
    }
    const activity = await this.prisma.activity.findUnique({
      where: { id: parent.activityId },
      select: { communityId: true },
    });

    const [rows, ownerUserIds, viewerIsAdmin] = await Promise.all([
      this.prisma.comment.findMany({
        where: { parentCommentId: topLevelCommentId },
        orderBy: { createdAt: 'asc' },
        include: { author: { select: AUTHOR_SELECT } },
      }),
      this.activity.getParticipantUserIds(parent.activityId),
      this.isCommunityAdmin(activity?.communityId ?? null, viewerUserId),
    ]);

    return this.toDtos(rows, viewerUserId, ownerUserIds, viewerIsAdmin);
  }

  /**
   * v1 §14.6 — one level of threaded replies, application-enforced. A
   * reply to a top-level comment attaches directly. A reply to a REPLY is
   * redirected to that reply's own parentCommentId (the original
   * top-level comment) — "still belongs to the parent comment," per the
   * doc — so depth can only ever be 0 or 1 by construction; no recursive
   * check needed anywhere that reads `parentCommentId` afterward.
   */
  private async resolveParentCommentId(
    activityId: string,
    parentCommentId: string | undefined,
  ): Promise<string | undefined> {
    if (!parentCommentId) return undefined;
    const parent = await this.prisma.comment.findUnique({
      where: { id: parentCommentId },
      select: { id: true, activityId: true, parentCommentId: true },
    });
    if (!parent || parent.activityId !== activityId) {
      throw new NotFoundException('Parent comment not found');
    }
    return parent.parentCommentId ?? parent.id;
  }

  /** Re-validates every mentioned id against real User rows and drops
   *  self-mentions — never trusts the client's own list as-is. */
  private async validateMentions(
    userId: string,
    mentionedUserIds: string[] | undefined,
  ): Promise<string[]> {
    if (!mentionedUserIds || mentionedUserIds.length === 0) return [];
    const candidates = [...new Set(mentionedUserIds)].filter(
      (id) => id !== userId,
    );
    if (candidates.length === 0) return [];
    const real = await this.prisma.user.findMany({
      where: { id: { in: candidates } },
      select: { id: true },
    });
    return real.map((u) => u.id);
  }

  async create(
    activityId: string,
    userId: string,
    content: string,
    parentCommentId?: string,
    mentionedUserIds?: string[],
  ): Promise<CommentDto> {
    await this.assertActivityExists(activityId);
    const resolvedParentId = await this.resolveParentCommentId(
      activityId,
      parentCommentId,
    );
    const validMentions = await this.validateMentions(userId, mentionedUserIds);

    const created = await this.prisma.comment.create({
      data: {
        activityId,
        authorId: userId,
        content,
        parentCommentId: resolvedParentId,
        mentionedUserIds: validMentions,
      },
      include: { author: { select: AUTHOR_SELECT } },
    });

    await this.notifyAfterCreate(
      created,
      userId,
      validMentions,
      resolvedParentId,
    );

    const mentionsById = await this.resolveMentions(validMentions);
    // The author can always edit/delete their own fresh comment.
    return this.toDto(
      created,
      { canEdit: true, canDelete: true },
      { likesCount: 0, likedByMe: false, repliesCount: 0 },
      mentionsById,
    );
  }

  /**
   * Fan-out priority, most-specific first, each recipient notified at
   * most once for this one action (via EngagementNotifierService's own
   * exclude set) — a user who's both @mentioned AND the parent comment's
   * author gets one notification (the mention), not two:
   *   1. @mentions — notif_comment_mention
   *   2. the parent comment's own author, on a genuine reply — notif_comment_reply_new
   *   3. everyone else already engaged with this card (owner/prior
   *      commenters) — the existing generic notif_comment_new
   */
  private async notifyAfterCreate(
    comment: Comment,
    actorUserId: string,
    validMentions: string[],
    resolvedParentId: string | undefined,
  ): Promise<void> {
    const alreadyNotified = new Set<string>();

    if (validMentions.length > 0) {
      await this.notifier.notifyUsers(
        validMentions,
        actorUserId,
        'notif_comment_mention',
        {
          activityId: comment.activityId,
          commentId: comment.id,
          authorId: actorUserId,
        },
      );
      for (const id of validMentions) alreadyNotified.add(id);
    }

    if (resolvedParentId) {
      const parent = await this.prisma.comment.findUnique({
        where: { id: resolvedParentId },
        select: { authorId: true },
      });
      if (parent && !alreadyNotified.has(parent.authorId)) {
        await this.notifier.notifyUsers(
          [parent.authorId],
          actorUserId,
          'notif_comment_reply_new',
          {
            activityId: comment.activityId,
            commentId: comment.id,
            parentCommentId: resolvedParentId,
            authorId: actorUserId,
          },
        );
        alreadyNotified.add(parent.authorId);
      }
    }

    if (comment.activityId) {
      await this.notifier.notifyCardEngagement(
        comment.activityId,
        actorUserId,
        'notif_comment_new',
        {
          activityId: comment.activityId,
          commentId: comment.id,
          authorId: actorUserId,
        },
        alreadyNotified,
      );
    }
  }

  async editComment(
    commentId: string,
    userId: string,
    newContent: string,
    mentionedUserIds?: string[],
  ): Promise<CommentDto> {
    const comment = await this.findOrThrow(commentId);
    if (comment.deletedAt) {
      throw new NotFoundException('Comment not found');
    }
    if (comment.authorId !== userId) {
      throw new ForbiddenException('Only the author can edit this comment');
    }
    const validMentions =
      mentionedUserIds === undefined
        ? extractMentionTokens(comment.content) // untouched — keep as-is
        : await this.validateMentions(userId, mentionedUserIds);

    const updated = await this.prisma.comment.update({
      where: { id: commentId },
      data: {
        content: newContent,
        editedAt: new Date(),
        ...(mentionedUserIds !== undefined
          ? { mentionedUserIds: validMentions }
          : {}),
      },
      include: { author: { select: AUTHOR_SELECT } },
    });
    const mentionsById = await this.resolveMentions(
      extractMentionTokens(updated.content),
    );
    return this.toDto(
      updated,
      { canEdit: true, canDelete: true },
      { likesCount: 0, likedByMe: false, repliesCount: 0 },
      mentionsById,
    );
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
      return this.toDto(
        comment,
        { canEdit: false, canDelete: false },
        { likesCount: 0, likedByMe: false, repliesCount: 0 },
        new Map(),
      );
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
      include: { author: { select: AUTHOR_SELECT } },
    });
    return this.toDto(
      deleted,
      { canEdit: false, canDelete: false },
      { likesCount: 0, likedByMe: false, repliesCount: 0 },
      new Map(),
    );
  }
}

export { DEFAULT_COMMENTS_LIMIT, MAX_COMMENTS_LIMIT };
