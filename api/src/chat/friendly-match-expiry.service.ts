import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { MessagesService } from './messages.service';
import { FriendlyMatchProposalPayload } from './mappers';

export const FRIENDLY_MATCH_EXPIRY_QUEUE = 'friendly-match-expiry';
export const FRIENDLY_MATCH_EXPIRY_SWEEP_JOB_ID = 'friendly-match-expiry-sweep';

// ProposeFriendlyMatchDto caps acceptanceDeadlineHours at 168 (7 days), so
// no still-pending invite can have a respondBy further out than
// createdAt + 168h. Bounding the scan at 14 days (2x margin) keeps this a
// bounded query rather than an unbounded full-table scan — same
// JSON-payload-filtered-in-application-code precedent this schema already
// uses elsewhere (Entry.memberUserIds, etc), since respondBy lives inside
// Message.payload, not a real column Prisma can filter on directly.
const LOOKBACK_DAYS = 14;

/**
 * v1 doc §8.1 — "same sweep-job shape as §9.4's PartnerRequest expiry,
 * applied to a second message/entity type." A dedicated small
 * service+processor pair (mirroring DeadlinesService/BoxRolloverService's
 * own shape) rather than folding into the already-large MessagesService —
 * this only needs `broadcastMessage` (made public for exactly this) plus
 * a direct Prisma scan.
 */
@Injectable()
export class FriendlyMatchExpiryService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly messages: MessagesService,
    private readonly notifications: NotificationsService,
    @InjectQueue(FRIENDLY_MATCH_EXPIRY_QUEUE) private readonly queue: Queue,
  ) {}

  async onModuleInit() {
    await this.queue.add(
      'sweep',
      {},
      {
        repeat: { pattern: '*/15 * * * *' }, // every 15 minutes
        jobId: FRIENDLY_MATCH_EXPIRY_SWEEP_JOB_ID,
      },
    );
  }

  /**
   * Safe to re-run: a meanwhile-accepted/declined invite no longer has
   * `status: 'pending'`, and an already-expired one no longer matches
   * either — same "re-check on fire" philosophy as every other sweep in
   * this codebase (DeadlinesService/BoxRolloverService/
   * AccountDeletionService/PartnerRequestsService.processExpirySweep).
   */
  async processExpirySweep(): Promise<number> {
    const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000);
    const candidates = await this.prisma.message.findMany({
      where: { kind: 'friendly_match_proposal', createdAt: { gte: since } },
    });
    const now = new Date();
    let expiredCount = 0;

    for (const message of candidates) {
      const payload =
        message.payload as unknown as FriendlyMatchProposalPayload;
      if (payload.status !== 'pending') continue;
      if (new Date(payload.respondBy) >= now) continue;

      const updated = await this.prisma.message.update({
        where: { id: message.id },
        data: {
          payload: {
            ...payload,
            status: 'expired',
          },
        },
      });
      expiredCount++;
      await this.messages.broadcastMessage(updated).catch(() => {});
      await this.notifications.notify(
        payload.proposedByUserId,
        'challenges',
        'notif_friendly_match_expired',
        { conversationId: message.conversationId, messageId: message.id },
      );
    }
    return expiredCount;
  }
}
