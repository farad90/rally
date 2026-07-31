import { Injectable, NotFoundException } from '@nestjs/common';
import { ActivityType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export interface AdminActivitySearchParams {
  q?: string;
  type?: ActivityType;
  communityId?: string;
  includeDeleted?: boolean;
  before?: Date;
  limit?: number;
}

/**
 * Roadmap V2 C1 (Admin Web Panel v1, Phase A). Deliberately separate from
 * ActivityService: that service owns feed-scoping/card-rendering business
 * logic (ownership, community membership, privacy redaction) — this is the
 * admin bypass of all of that, gated entirely by AdminGuard rather than any
 * per-row visibility rule. Plain Prisma reads/writes over the same table,
 * no duplicated business logic.
 */
@Injectable()
export class AdminActivitiesService {
  constructor(private readonly prisma: PrismaService) {}

  async search(params: AdminActivitySearchParams) {
    const limit = Math.min(
      Math.max(params.limit ?? DEFAULT_LIMIT, 1),
      MAX_LIMIT,
    );
    const where: Prisma.ActivityWhereInput = {
      ...(params.includeDeleted ? {} : { deletedAt: null }),
      ...(params.type ? { type: params.type } : {}),
      ...(params.communityId ? { communityId: params.communityId } : {}),
      ...(params.q ? { id: { contains: params.q, mode: 'insensitive' } } : {}),
      ...(params.before ? { createdAt: { lt: params.before } } : {}),
    };

    const rows = await this.prisma.activity.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit + 1,
      include: { community: { select: { id: true, name: true } } },
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const nextBefore = hasMore ? items[items.length - 1].createdAt : null;
    return { items, nextBefore };
  }

  async getById(id: string) {
    // Ignores deletedAt on purpose — an admin reviewing/undoing a
    // moderation action needs to see what they deleted, not a 404.
    const activity = await this.prisma.activity.findUnique({
      where: { id },
      include: { community: { select: { id: true, name: true } } },
    });
    if (!activity) {
      throw new NotFoundException('Activity not found');
    }
    return activity;
  }

  async softDelete(id: string, adminUserId: string) {
    const activity = await this.getById(id);
    if (activity.deletedAt) {
      // Idempotent, same convention as CommentsService.deleteComment.
      return activity;
    }
    return this.prisma.activity.update({
      where: { id },
      data: { deletedAt: new Date(), deletedBy: adminUserId },
      include: { community: { select: { id: true, name: true } } },
    });
  }

  async restore(id: string) {
    const activity = await this.getById(id);
    if (!activity.deletedAt) {
      return activity;
    }
    return this.prisma.activity.update({
      where: { id },
      data: { deletedAt: null, deletedBy: null },
      include: { community: { select: { id: true, name: true } } },
    });
  }
}
