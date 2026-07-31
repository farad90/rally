import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EngagementNotifierService } from './engagement-notifier.service';

export interface LikeSummary {
  count: number;
  likedByMe: boolean;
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
}
