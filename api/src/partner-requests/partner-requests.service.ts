import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PartnerRequest, PartnerRequestStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ConversationsService } from '../chat/conversations.service';
import { MessagesService } from '../chat/messages.service';
import { CreatePartnerRequestDto } from './dto/create-partner-request.dto';

export const PARTNER_REQUEST_EXPIRY_QUEUE = 'partner-request-expiry';
export const PARTNER_REQUEST_EXPIRY_SWEEP_JOB_ID =
  'partner-request-expiry-sweep';

export interface PartnerRequestParticipant {
  id: string;
  name: string;
  initials: string;
  tone: string;
  avatarUrl: string | null;
}

/**
 * Roadmap V2 follow-up — real Partner Finder, replacing
 * src/store/chat.ts's fully local/simulated implementation (see that
 * file's own doc comment for the exact "no backend model at all" gap this
 * closes, and PartnerRequest's schema comment for the JSON-array design
 * choice). `simulateApplicant` has no real-world equivalent and is
 * dropped outright on the frontend, not ported — a real applicant is
 * just another real user calling `apply`.
 *
 * Player Connection & Game Discovery v1 (docs/rally-player-connection-
 * discovery-v1.md) §9 extends this with `purpose`/`city`, participant
 * withdraw/remove (§9.2), a creator-only cancel, and an auto-expiry sweep
 * (§9.4) registered once at boot — same "always schedule a sweep, let it
 * re-check state on fire" shape as AccountDeletionService's own daily
 * sweep, just on a much tighter cadence since a match slot is a
 * near-term event, not a 10-day grace window.
 */
@Injectable()
export class PartnerRequestsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly conversations: ConversationsService,
    private readonly messages: MessagesService,
    @InjectQueue(PARTNER_REQUEST_EXPIRY_QUEUE)
    private readonly expiryQueue: Queue,
  ) {}

  async onModuleInit() {
    await this.expiryQueue.add(
      'sweep',
      {},
      {
        repeat: { pattern: '*/30 * * * *' }, // every 30 minutes
        jobId: PARTNER_REQUEST_EXPIRY_SWEEP_JOB_ID,
      },
    );
  }

  /**
   * Resolves creator/applicant/accepted user ids into real display data
   * (name/initials/tone/avatarUrl) — same shape/reasoning as
   * ActivityCardParticipant (api/src/activity/activity.service.ts):
   * the frontend renders real people, it shouldn't have to separately
   * resolve a raw id array itself.
   */
  private async toDto(pr: PartnerRequest) {
    const applicantIds = pr.applicantUserIds as string[];
    const acceptedIds = pr.acceptedUserIds as string[];
    const allIds = Array.from(
      new Set([pr.creatorUserId, ...applicantIds, ...acceptedIds]),
    );
    const users =
      allIds.length === 0
        ? []
        : await this.prisma.user.findMany({
            where: { id: { in: allIds } },
            select: {
              id: true,
              name: true,
              username: true,
              initials: true,
              tone: true,
              avatarUrl: true,
            },
          });
    const byId = new Map(users.map((u) => [u.id, u]));
    const toParticipant = (id: string): PartnerRequestParticipant =>
      byId.get(id) ?? {
        id,
        name: 'Unknown',
        username: 'unknown',
        initials: '??',
        tone: 'a1',
        avatarUrl: null,
      };

    return {
      id: pr.id,
      sportId: pr.sportId,
      purpose: pr.purpose,
      levelMin: pr.levelMin,
      levelMax: pr.levelMax,
      scheduledAt: pr.scheduledAt,
      venueId: pr.venueId,
      city: pr.city,
      format: pr.format,
      playersNeeded: pr.playersNeeded,
      status: pr.status,
      createdAt: pr.createdAt,
      creator: toParticipant(pr.creatorUserId),
      applicants: applicantIds.map(toParticipant),
      accepted: acceptedIds.map(toParticipant),
    };
  }

  async create(userId: string, dto: CreatePartnerRequestDto) {
    // §9.1 — "already have a court? Yes -> venueId, No -> city." A radio
    // choice on the frontend; the one thing the backend actually needs to
    // guarantee is that a request never has NEITHER (an un-locatable game).
    if (!dto.venueId && !dto.city) {
      throw new BadRequestException('Either a venue or a city is required');
    }
    const created = await this.prisma.partnerRequest.create({
      data: {
        creatorUserId: userId,
        sportId: dto.sportId,
        purpose: dto.purpose ?? 'match',
        levelMin: dto.levelMin,
        levelMax: dto.levelMax,
        scheduledAt: new Date(dto.scheduledAt),
        venueId: dto.venueId,
        city: dto.city,
        format: dto.format,
        playersNeeded: dto.playersNeeded,
      },
    });
    return this.toDto(created);
  }

  async list(opts: { sportId?: string; status?: string } = {}) {
    const requests = await this.prisma.partnerRequest.findMany({
      where: {
        ...(opts.sportId ? { sportId: opts.sportId } : {}),
        status: (opts.status as PartnerRequestStatus | undefined) ?? 'open',
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return Promise.all(requests.map((r) => this.toDto(r)));
  }

  async apply(requestId: string, userId: string) {
    const request = await this.prisma.partnerRequest.findUnique({
      where: { id: requestId },
    });
    if (!request) throw new NotFoundException('Partner request not found');
    if (request.creatorUserId === userId) {
      throw new ForbiddenException('Cannot apply to your own partner request');
    }
    const applicantIds = request.applicantUserIds as string[];
    if (applicantIds.includes(userId)) return this.toDto(request); // idempotent

    const updated = await this.prisma.partnerRequest.update({
      where: { id: requestId },
      data: { applicantUserIds: [...applicantIds, userId] },
    });
    return this.toDto(updated);
  }

  /**
   * Creator-only. Once `acceptedUserIds` reaches `playersNeeded`, marks
   * the request `filled` and provisions a real group Conversation
   * (creator + every accepted applicant) with a `partner_group_created`
   * system line — the same auto-provisioning shape this app already uses
   * for challenge-accepted/training-request flows, just for N members
   * instead of 2 (see ConversationsService.createGroupInternal).
   */
  async accept(
    requestId: string,
    callerUserId: string,
    applicantUserId: string,
  ) {
    const request = await this.prisma.partnerRequest.findUnique({
      where: { id: requestId },
    });
    if (!request) throw new NotFoundException('Partner request not found');
    if (request.creatorUserId !== callerUserId) {
      throw new ForbiddenException('Only the creator can accept an applicant');
    }
    const applicantIds = request.applicantUserIds as string[];
    if (!applicantIds.includes(applicantUserId)) {
      throw new NotFoundException('That user has not applied to this request');
    }

    const acceptedIds = request.acceptedUserIds as string[];
    if (acceptedIds.includes(applicantUserId)) return this.toDto(request); // idempotent
    const nextAccepted = [...acceptedIds, applicantUserId];
    const filled = nextAccepted.length >= request.playersNeeded;

    const updated = await this.prisma.partnerRequest.update({
      where: { id: requestId },
      data: {
        acceptedUserIds: nextAccepted,
        status: filled ? 'filled' : 'open',
      },
    });

    if (filled) {
      const memberIds = Array.from(
        new Set([request.creatorUserId, ...nextAccepted]),
      );
      const conversation = await this.conversations.createGroupInternal(
        memberIds,
        { type: 'partner_request', id: requestId },
      );
      await this.messages.postSystemLine(
        conversation.id,
        'partner_group_created',
      );
    }

    return this.toDto(updated);
  }

  /**
   * §9.2 — an applicant or an already-accepted participant removes
   * themselves. A no-op (not an error) if the caller has no standing on
   * this request at all — matching this codebase's "departure actions are
   * idempotent" precedent (e.g. Like's own userId-scoped deleteMany).
   */
  async withdraw(requestId: string, userId: string) {
    const request = await this.prisma.partnerRequest.findUnique({
      where: { id: requestId },
    });
    if (!request) throw new NotFoundException('Partner request not found');
    const applicantIds = request.applicantUserIds as string[];
    const acceptedIds = request.acceptedUserIds as string[];
    if (!applicantIds.includes(userId) && !acceptedIds.includes(userId)) {
      return this.toDto(request);
    }
    return this.removeParticipant(request, userId, { removedByCreator: false });
  }

  /** §9.2 — creator-only removal of an already-accepted participant. */
  async remove(requestId: string, callerUserId: string, targetUserId: string) {
    const request = await this.prisma.partnerRequest.findUnique({
      where: { id: requestId },
    });
    if (!request) throw new NotFoundException('Partner request not found');
    if (request.creatorUserId !== callerUserId) {
      throw new ForbiddenException('Only the creator can remove a participant');
    }
    const acceptedIds = request.acceptedUserIds as string[];
    if (!acceptedIds.includes(targetUserId)) {
      throw new NotFoundException('That user is not an accepted participant');
    }
    return this.removeParticipant(request, targetUserId, {
      removedByCreator: true,
    });
  }

  /**
   * Shared unwind for withdraw/remove — §9.2's own open questions,
   * resolved: a departure that drops a `filled` request below capacity
   * auto-reopens it (§13's stated default; the creator can still cancel
   * outright via `cancel` below), and — "correctly unwind the group
   * Conversation membership if the request was already filled" — removes
   * the departing user from the auto-provisioned group chat and posts a
   * system line so the remaining participants see what happened, mirroring
   * `accept`'s own `partner_group_created` precedent.
   */
  private async removeParticipant(
    request: PartnerRequest,
    userId: string,
    opts: { removedByCreator: boolean },
  ) {
    const applicantIds = (request.applicantUserIds as string[]).filter(
      (id) => id !== userId,
    );
    const acceptedIds = (request.acceptedUserIds as string[]).filter(
      (id) => id !== userId,
    );
    const wasFilled = request.status === 'filled';
    const nextStatus: PartnerRequestStatus =
      wasFilled && acceptedIds.length < request.playersNeeded
        ? 'open'
        : request.status;

    const updated = await this.prisma.partnerRequest.update({
      where: { id: request.id },
      data: {
        applicantUserIds: applicantIds,
        acceptedUserIds: acceptedIds,
        status: nextStatus,
      },
    });

    if (wasFilled) {
      const conversation = await this.conversations.findByContextRef(
        'partner_request',
        request.id,
      );
      if (conversation) {
        await this.conversations.removeMember(conversation.id, userId);
        // No userId/name params — UGC display names aren't resolved
        // client-side from a raw id (see mappers.ts's SystemPayload/
        // src/store/chat.ts's `t(system.key, system.params)`), so these
        // stay generic, same as partner_group_created's own no-params line.
        await this.messages.postSystemLine(
          conversation.id,
          opts.removedByCreator
            ? 'partner_participant_removed'
            : 'partner_participant_withdrew',
        );
      }
    }

    return this.toDto(updated);
  }

  /**
   * §13's own stated default — "organizer can still cancel outright" even
   * though a dropped-below-capacity request auto-reopens rather than
   * auto-cancelling. Idempotent (re-cancelling an already-cancelled
   * request is a no-op) since this is a terminal state with nothing left
   * to unwind twice.
   */
  async cancel(requestId: string, userId: string) {
    const request = await this.prisma.partnerRequest.findUnique({
      where: { id: requestId },
    });
    if (!request) throw new NotFoundException('Partner request not found');
    if (request.creatorUserId !== userId) {
      throw new ForbiddenException('Only the creator can cancel this request');
    }
    if (request.status === 'cancelled') return this.toDto(request);

    const updated = await this.prisma.partnerRequest.update({
      where: { id: requestId },
      data: { status: 'cancelled' },
    });

    const conversation = await this.conversations.findByContextRef(
      'partner_request',
      requestId,
    );
    if (conversation) {
      await this.messages.postSystemLine(
        conversation.id,
        'partner_request_cancelled',
      );
    }

    return this.toDto(updated);
  }

  /**
   * §9.4 — sweeps every still-`open`/unfilled request whose `scheduledAt`
   * has passed into `expired`. Safe to re-run: an already-expired (or
   * meanwhile-filled/cancelled) row no longer matches the `status: 'open'`
   * filter, so there's nothing idempotency-unsafe here — same "re-check on
   * fire" philosophy as DeadlinesService/BoxRolloverService/
   * AccountDeletionService's own sweeps.
   */
  async processExpirySweep(): Promise<number> {
    const due = await this.prisma.partnerRequest.findMany({
      where: { status: 'open', scheduledAt: { lte: new Date() } },
      select: { id: true },
    });
    if (due.length > 0) {
      await this.prisma.partnerRequest.updateMany({
        where: { id: { in: due.map((d) => d.id) } },
        data: { status: 'expired' },
      });
    }
    return due.length;
  }
}
