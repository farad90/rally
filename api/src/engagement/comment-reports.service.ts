import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Instagram-style comments rebuild — "Report inappropriate comments".
 * Persist-only for this pass, matching the request's own named scope
 * ("Users can... Report inappropriate comments" — no moderation UI
 * named). A real admin review queue is separate, larger follow-up work,
 * mirroring how the Admin Panel's Activity moderation queue (C1) was its
 * own dedicated phase rather than a rider on a smaller feature.
 */
@Injectable()
export class CommentReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async report(
    commentId: string,
    reporterId: string,
    reason: string | undefined,
  ): Promise<{ id: string }> {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: { id: true },
    });
    if (!comment) throw new NotFoundException('Comment not found');

    const created = await this.prisma.commentReport.create({
      data: { commentId, reporterId, reason },
      select: { id: true },
    });
    return created;
  }
}
