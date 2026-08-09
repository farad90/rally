import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EngagementNotifierService } from './engagement-notifier.service';

export interface LikeSummary {
  count: number;
  likedByMe: boolean;
}

// Player Connection & Game Discovery v1 §14.4 — the likes-list modal.
// Render-ready, same "flat, resolved DTO" convention as CommentDto/
// ActivityCardData (the frontend never re-joins User itself).
export interface LikerDto {
  likeId: string;
  userId: string;
  name: string;
  username: string;
  initials: string;
  tone: string;
  avatarUrl: string | null;
  likedAt: string;
}

export interface LikersPage {
  items: LikerDto[];
  nextBefore: string | null;
}

@Injectable()
export class LikesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: EngagementNotifierService,
  ) {}

  private async assertActivityExists(activityId: string): Promise<void> {
    const exists = await this.prisma.activity.findUnique({
      where: { id: activityId },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('Activity not found');
  }

  async summary(activityId: string, userId: string): Promise<LikeSummary> {
    const [count, mine] = await Promise.all([
      this.prisma.like.count({ where: { activityId } }),
      this.prisma.like.findUnique({
        where: { userId_activityId: { userId, activityId } },
        select: { id: true },
      }),
    ]);
    return { count, likedByMe: mine != null };
  }

  /**
   * Idempotent — liking an already-liked card is a no-op (relies on the
   * unique(userId, activityId) index; a P2002 on a concurrent double-tap
   * is swallowed rather than surfaced as an error), and only fans out the
   * "someone liked your card" notification the first time.
   */
  async like(activityId: string, userId: string): Promise<LikeSummary> {
    await this.assertActivityExists(activityId);
    let created = true;
    try {
      await this.prisma.like.create({ data: { activityId, userId } });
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
      await this.notifier.notifyCardEngagement(
        activityId,
        userId,
        'notif_like_new',
        {
          activityId,
          actorId: userId,
        },
      );
    }
    return this.summary(activityId, userId);
  }

  async unlike(activityId: string, userId: string): Promise<LikeSummary> {
    await this.assertActivityExists(activityId);
    await this.prisma.like.deleteMany({ where: { activityId, userId } });
    return this.summary(activityId, userId);
  }

  /**
   * §14.4 — who liked this card, newest first. Cursor-paginated the same
   * way ActivityController.listFeed/MessagesService.listMessages already
   * are: fetch `limit + 1` rows, the extra row (if present) both proves
   * there's more and supplies `nextBefore`.
   */
  async listLikers(
    activityId: string,
    opts: { before?: Date; limit: number },
  ): Promise<LikersPage> {
    await this.assertActivityExists(activityId);
    const rows = await this.prisma.like.findMany({
      where: {
        activityId,
        ...(opts.before ? { createdAt: { lt: opts.before } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: opts.limit + 1,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            initials: true,
            tone: true,
            avatarUrl: true,
          },
        },
      },
    });
    const hasMore = rows.length > opts.limit;
    const page = hasMore ? rows.slice(0, opts.limit) : rows;
    return {
      items: page.map((r) => ({
        likeId: r.id,
        userId: r.user.id,
        name: r.user.name,
        username: r.user.username,
        initials: r.user.initials,
        tone: r.user.tone,
        avatarUrl: r.user.avatarUrl,
        likedAt: r.createdAt.toISOString(),
      })),
      nextBefore: hasMore
        ? page[page.length - 1].createdAt.toISOString()
        : null,
    };
  }
}
