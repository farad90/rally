import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ConversationsService } from './conversations.service';
import { toWireMessage } from './mappers';
import {
  ResultsService,
  ReporterSetScore,
} from '../competitions/results/results.service';
import { DeadlinesService } from '../competitions/deadlines/deadlines.service';
import { LadderRules } from '../competitions/format-rules/resolve';

export interface ScheduleSlotInput {
  dayOffset: number;
  hour: number;
  venueId: string;
  court: string;
}

/**
 * Structured messages (v2 §6.3): scheduling proposals and score
 * confirmations are chat messages, not separate screens. A message born
 * from a real ladder/bracket/pool challenge (Phase 3) carries `fixtureId`
 * and drives the actual Fixture through the SAME engine (ResultsService) —
 * an ad-hoc/friendly match (src/store/chat.ts's reportAdHocMatch) has no
 * fixtureId and stays a standalone chat record, never touching standings.
 */
@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly conversations: ConversationsService,
    private readonly results: ResultsService,
    private readonly deadlines: DeadlinesService,
  ) {}

  async listMessages(conversationId: string, userId: string) {
    await this.conversations.assertMember(conversationId, userId);
    const messages = await this.prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
    });
    return messages.map((m) => toWireMessage(m, userId));
  }

  /** Internal — auto-provisioning trigger helper (challenge accepted, etc). */
  async postSystemLine(
    conversationId: string,
    key: string,
    params?: Record<string, unknown>,
  ) {
    return this.prisma.message.create({
      data: {
        conversationId,
        kind: 'system',
        payload: { key, params } as unknown as Prisma.InputJsonValue,
      },
    });
  }

  /** Internal — challenge-accepted auto-provisioning (v2 §6.2): a pending schedule_proposal card, empty until someone fills it in. */
  async postInitialScheduleProposal(
    conversationId: string,
    fixtureId?: string,
  ) {
    return this.prisma.message.create({
      data: {
        conversationId,
        kind: 'schedule_proposal',
        fixtureId,
        payload: { status: 'pending' },
      },
    });
  }

  /**
   * Fills in the pending schedule_proposal card (mirrors
   * src/store/chat.ts's proposeSchedule — updates the existing message,
   * never creates a second one). If the message is tied to a real Fixture,
   * this also sets the Fixture's schedule and — closing Phase 3's
   * documented gap — finally schedules the resultReportingWindowHours
   * deadline job from the agreed time, since that's the trigger point
   * that didn't exist yet before chat scheduling was wired up.
   */
  async proposeSchedule(
    conversationId: string,
    userId: string,
    slot: ScheduleSlotInput,
  ) {
    await this.conversations.assertMember(conversationId, userId);
    const pending = await this.prisma.message.findFirst({
      where: { conversationId, kind: 'schedule_proposal' },
      orderBy: { createdAt: 'desc' },
    });
    if (!pending)
      throw new NotFoundException(
        'No schedule proposal exists in this conversation yet',
      );

    const updated = await this.prisma.message.update({
      where: { id: pending.id },
      data: {
        payload: {
          status: 'accepted',
          ...slot,
        },
      },
    });

    if (pending.fixtureId) {
      const scheduledAt = this.slotToDate(slot.dayOffset, slot.hour);
      const fixture = await this.prisma.fixture.update({
        where: { id: pending.fixtureId },
        data: {
          scheduledAt,
          venueId: slot.venueId,
          court: slot.court,
          status: 'scheduled',
        },
        include: { stage: true },
      });
      if (fixture.stage.type === 'ladder') {
        const rules = fixture.stage.config as unknown as LadderRules;
        const deadline = new Date(
          scheduledAt.getTime() + rules.resultReportingWindowHours * 3_600_000,
        );
        await this.deadlines.scheduleResultReportingDeadline(
          fixture.id,
          deadline,
        );
      }
    }

    return toWireMessage(updated, userId);
  }

  private slotToDate(dayOffset: number, hour: number): Date {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + dayOffset);
    d.setHours(hour, 0, 0, 0);
    return d;
  }

  /**
   * Posts a score_submission card. If this conversation's schedule_proposal
   * message carries a fixtureId, the real score is submitted through
   * ResultsService (Phase 3's engine — validated, standings-affecting) and
   * mirrored here for the chat UI; otherwise this is purely a chat-local
   * ad-hoc match record (src/store/chat.ts's reportAdHocMatch).
   */
  async postScore(
    conversationId: string,
    userId: string,
    sets: ReporterSetScore[],
  ) {
    await this.conversations.assertMember(conversationId, userId);
    const fixtureId = await this.findConversationFixtureId(conversationId);

    if (fixtureId) {
      await this.results.submitResult(fixtureId, userId, sets);
    }

    const created = await this.prisma.message.create({
      data: {
        conversationId,
        fixtureId,
        kind: 'score_submission',
        payload: {
          status: 'pending',
          reportedByUserId: userId,
          sets: sets.map((s) => ({
            reporterScore: s.you,
            opponentScore: s.opp,
          })),
        },
      },
    });
    return toWireMessage(created, userId);
  }

  /** Mirrors src/store/chat.ts's confirmScore. Delegates to the real engine when fixture-linked. */
  async confirmScore(
    conversationId: string,
    userId: string,
    messageId: string,
  ) {
    await this.conversations.assertMember(conversationId, userId);
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
    });
    if (
      !message ||
      message.conversationId !== conversationId ||
      message.kind !== 'score_submission'
    ) {
      throw new NotFoundException(
        'Score message not found in this conversation',
      );
    }
    const payload = message.payload as {
      status: string;
      reportedByUserId: string;
      sets: unknown;
    };
    if (payload.status === 'confirmed')
      throw new BadRequestException('Already confirmed');

    if (message.fixtureId) {
      await this.results.confirmResult(message.fixtureId, userId);
    }

    const updated = await this.prisma.message.update({
      where: { id: messageId },
      data: {
        payload: {
          ...payload,
          status: 'confirmed',
        } as unknown as Prisma.InputJsonValue,
      },
    });
    return toWireMessage(updated, userId);
  }

  private async findConversationFixtureId(
    conversationId: string,
  ): Promise<string | undefined> {
    const withFixture = await this.prisma.message.findFirst({
      where: { conversationId, fixtureId: { not: null } },
      orderBy: { createdAt: 'desc' },
    });
    return withFixture?.fixtureId ?? undefined;
  }
}
