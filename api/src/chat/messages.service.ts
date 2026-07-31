import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Message, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ConversationsService } from './conversations.service';
import { toWireMessage } from './mappers';
import {
  ResultsService,
  ReporterSetScore,
} from '../competitions/results/results.service';
import { DeadlinesService } from '../competitions/deadlines/deadlines.service';
import { LadderRules } from '../competitions/format-rules/resolve';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TelegramCardPosterService } from '../notifications/telegram-card-poster';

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
    private readonly realtime: RealtimeGateway,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
    private readonly cardPoster: TelegramCardPosterService,
  ) {}

  /**
   * Roadmap V2 B12 — fans a just-created/updated message out to every
   * member's personal `user:<id>` room, each with their OWN viewer-relative
   * `toWireMessage` (score sets are {you, opp} relative to who's looking —
   * see mappers.ts — so this can never emit one shared payload for
   * everyone the way a single conversation-room broadcast would have to).
   * Called from every message create/update path below; never awaited by
   * callers of THIS method for the same reason NotificationsService's own
   * emit isn't — fire-and-forget, the REST endpoints stay the source of
   * truth a client re-syncs from on reconnect.
   */
  private async broadcastMessage(message: Message): Promise<void> {
    const memberIds = await this.conversations.getMemberUserIds(
      message.conversationId,
    );
    for (const memberId of memberIds) {
      this.realtime.emitToUser(memberId, 'message:new', {
        conversationId: message.conversationId,
        message: toWireMessage(message, memberId),
      });
    }
  }

  /**
   * Cursor-paginated, same shape/convention as ActivityService.listMyFeed
   * (`before`/`limit` in, `{ items, nextBefore }` out) — this used to be a
   * plain unbounded `findMany`, which degrades linearly with conversation
   * length (Roadmap V2 A9). Fetches DESC (newest first, one extra row to
   * detect `nextBefore`) then reverses to the ASC order the chat thread
   * renders in, so the wire shape a caller sees per message is unchanged.
   */
  async listMessages(
    conversationId: string,
    userId: string,
    opts: { before?: Date; limit: number },
  ) {
    await this.conversations.assertMember(conversationId, userId);
    const rows = await this.prisma.message.findMany({
      where: {
        conversationId,
        ...(opts.before ? { createdAt: { lt: opts.before } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: opts.limit + 1,
    });
    const hasMore = rows.length > opts.limit;
    const page = rows.slice(0, opts.limit);
    const nextBefore = hasMore
      ? page[page.length - 1].createdAt.toISOString()
      : null;
    return {
      items: page.reverse().map((m) => toWireMessage(m, userId)),
      nextBefore,
    };
  }

  /** Internal — auto-provisioning trigger helper (challenge accepted, etc). */
  async postSystemLine(
    conversationId: string,
    key: string,
    params?: Record<string, unknown>,
  ) {
    const created = await this.prisma.message.create({
      data: {
        conversationId,
        kind: 'system',
        payload: { key, params } as unknown as Prisma.InputJsonValue,
      },
    });
    this.broadcastMessage(created).catch(() => {});
    return created;
  }

  /** Internal — coach doc §5: "a request card in the dm" for a just-created
   *  coaching Relationship. Was a raw `prisma.message.create` inline in
   *  RelationshipsService before Roadmap V2 B12 — moved here so it goes
   *  through the same broadcastMessage every other message creation path
   *  does (that raw call was the one place in the codebase that bypassed
   *  MessagesService entirely, confirmed by grepping every
   *  `prisma.message.create` call site before adding this). */
  async postTrainingRequest(
    conversationId: string,
    relationshipId: string,
    requestedByUserId: string,
  ) {
    const created = await this.prisma.message.create({
      data: {
        conversationId,
        kind: 'training_request',
        payload: {
          relationshipId,
          status: 'pending',
          requestedByUserId,
        },
      },
    });
    this.broadcastMessage(created).catch(() => {});
    return created;
  }

  /** Internal — challenge-accepted auto-provisioning (v2 §6.2): a pending schedule_proposal card, empty until someone fills it in. */
  async postInitialScheduleProposal(
    conversationId: string,
    fixtureId?: string,
  ) {
    const created = await this.prisma.message.create({
      data: {
        conversationId,
        kind: 'schedule_proposal',
        fixtureId,
        payload: { status: 'pending' },
      },
    });
    this.broadcastMessage(created).catch(() => {});
    return created;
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

      // B9 (Roadmap V2) — fixtureScheduled Activity, mirrors
      // challengeAccepted's existing create+notify+cardPoster pattern.
      // Mirrored on the non-ladder side by ResultsService.scheduleFixture.
      if (fixture.entryAId && fixture.entryBId) {
        const scheduledActivity = await this.activity.create({
          type: 'fixtureScheduled',
          payload: {
            fixtureId: fixture.id,
            entryAId: fixture.entryAId,
            entryBId: fixture.entryBId,
            scheduledAt: scheduledAt.toISOString(),
            venueId: slot.venueId,
            court: slot.court,
          },
          competitionId: fixture.stage.competitionId,
        });
        await this.cardPoster.enqueueIfEligible(scheduledActivity.id);
        const [entryA, entryB] = await Promise.all([
          this.prisma.entry.findUnique({ where: { id: fixture.entryAId } }),
          this.prisma.entry.findUnique({ where: { id: fixture.entryBId } }),
        ]);
        const memberUserIds = [
          ...((entryA?.memberUserIds as string[]) ?? []),
          ...((entryB?.memberUserIds as string[]) ?? []),
        ];
        for (const memberUserId of memberUserIds) {
          await this.notifications.notify(
            memberUserId,
            'competitions',
            'notif_fixture_scheduled',
            { fixtureId: fixture.id },
          );
        }
      }
    }

    this.broadcastMessage(updated).catch(() => {});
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
    this.broadcastMessage(created).catch(() => {});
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
    this.broadcastMessage(updated).catch(() => {});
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
