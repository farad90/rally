import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PartnerRequest } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ConversationsService } from '../chat/conversations.service';
import { MessagesService } from '../chat/messages.service';
import { CreatePartnerRequestDto } from './dto/create-partner-request.dto';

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
 */
@Injectable()
export class PartnerRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly conversations: ConversationsService,
    private readonly messages: MessagesService,
  ) {}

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
        initials: '??',
        tone: 'a1',
        avatarUrl: null,
      };

    return {
      id: pr.id,
      sportId: pr.sportId,
      levelMin: pr.levelMin,
      levelMax: pr.levelMax,
      scheduledAt: pr.scheduledAt,
      venueId: pr.venueId,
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
    const created = await this.prisma.partnerRequest.create({
      data: {
        creatorUserId: userId,
        sportId: dto.sportId,
        levelMin: dto.levelMin,
        levelMax: dto.levelMax,
        scheduledAt: new Date(dto.scheduledAt),
        venueId: dto.venueId,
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
        status: (opts.status as 'open' | 'filled' | 'cancelled' | undefined) ?? 'open',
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
  async accept(requestId: string, callerUserId: string, applicantUserId: string) {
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
}
