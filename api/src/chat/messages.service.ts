import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Message, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ConversationsService } from './conversations.service';
import { toWireMessage, FriendlyMatchProposalPayload } from './mappers';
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
import { ProposeFriendlyMatchDto } from './dto/propose-friendly-match.dto';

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
   * truth a client re-syncs from on reconnect. Public (not just used
   * internally) — v1's FriendlyMatchExpiryService reuses this exact
   * fan-out for its own status-update-by-sweep case rather than
   * reimplementing the same per-member relative-rendering loop.
   */
  async broadcastMessage(message: Message): Promise<void> {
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
    } else {
      // v1 §8.2 — a Friendly Match's ad-hoc score never touches
      // Fixture/standings, but confirming it now also creates a real
      // matchResult Activity (the one addition this doc makes to an
      // otherwise-unchanged reportAdHocMatch flow) so the match shows up
      // in the feed and both players' profile history.
      await this.emitFriendlyMatchResultActivity(conversationId, userId, {
        reportedByUserId: payload.reportedByUserId,
        sets: payload.sets as Array<{
          reporterScore: number;
          opponentScore: number;
        }>,
      });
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

  /**
   * v1 §8.2 — winner/loser is computed the exact same way mappers.ts's
   * `toWireMessage` already computes `youWon` for the score_submission
   * card itself (majority of sets won) — not a second, divergent notion
   * of "who won" for the same reported score.
   */
  private async emitFriendlyMatchResultActivity(
    conversationId: string,
    confirmingUserId: string,
    payload: {
      reportedByUserId: string;
      sets: Array<{ reporterScore: number; opponentScore: number }>;
    },
  ): Promise<void> {
    const memberIds = await this.conversations.getMemberUserIds(conversationId);
    const reporterId = payload.reportedByUserId;
    const opponentId = memberIds.find((id) => id !== reporterId);
    if (!opponentId) return; // no real opponent to attribute a result to

    const reporterSetsWon = payload.sets.reduce(
      (won, s) => won + (s.reporterScore > s.opponentScore ? 1 : 0),
      0,
    );
    const reporterWon = reporterSetsWon > payload.sets.length / 2;
    const winnerUserId = reporterWon ? reporterId : opponentId;
    const loserUserId = reporterWon ? opponentId : reporterId;

    // Doubles extension — pull each side's partner off the most recent
    // friendly_match_proposal in this conversation, if it's a fully
    // accepted doubles one (both partner fields set — see
    // respondToFriendlyMatch). Absent for singles, and for any doubles
    // invite that somehow reached this point without both partners
    // (shouldn't happen post-accept-time validation, but a graceful
    // degradation to a singles-shaped Activity beats a crash either way).
    const proposal = await this.prisma.message.findFirst({
      where: { conversationId, kind: 'friendly_match_proposal' },
      orderBy: { createdAt: 'desc' },
    });
    const proposalPayload = proposal?.payload as
      FriendlyMatchProposalPayload | undefined;
    let winnerPartnerUserId: string | undefined;
    let loserPartnerUserId: string | undefined;
    if (
      proposalPayload?.format === 'doubles' &&
      proposalPayload.proposerPartnerUserId &&
      proposalPayload.responderPartnerUserId
    ) {
      const reporterIsProposer =
        proposalPayload.proposedByUserId === reporterId;
      const reporterPartner = reporterIsProposer
        ? proposalPayload.proposerPartnerUserId
        : proposalPayload.responderPartnerUserId;
      const opponentPartner = reporterIsProposer
        ? proposalPayload.responderPartnerUserId
        : proposalPayload.proposerPartnerUserId;
      winnerPartnerUserId = reporterWon ? reporterPartner : opponentPartner;
      loserPartnerUserId = reporterWon ? opponentPartner : reporterPartner;
    }

    const matchResultActivity = await this.activity.create({
      type: 'matchResult',
      payload: {
        winnerUserId,
        loserUserId,
        ...(winnerPartnerUserId ? { winnerPartnerUserId } : {}),
        ...(loserPartnerUserId ? { loserPartnerUserId } : {}),
        scoreJson: {
          sets: payload.sets.map((s) => ({
            a: s.reporterScore,
            b: s.opponentScore,
          })),
        },
        friendly: true,
      },
    });
    await this.cardPoster.enqueueIfEligible(matchResultActivity.id);

    const notifyUserIds = new Set(
      [...memberIds, winnerPartnerUserId, loserPartnerUserId].filter(
        (v): v is string => !!v,
      ),
    );
    const notifParams: Record<string, unknown> = { winnerUserId, loserUserId };
    if (winnerPartnerUserId)
      notifParams.winnerPartnerUserId = winnerPartnerUserId;
    if (loserPartnerUserId) notifParams.loserPartnerUserId = loserPartnerUserId;
    for (const memberId of notifyUserIds) {
      if (memberId === confirmingUserId) continue; // the confirmer already knows
      await this.notifications.notify(
        memberId,
        'competitions',
        'notif_match_result_confirmed',
        notifParams,
      );
    }
  }

  /**
   * Doubles extension (v1 §8.1) — validates a partner id: must be a real,
   * distinct user, never the caller themself or anyone already declared
   * on the OTHER side of this same proposal (the DM's other member at
   * propose time; the proposer + their partner at accept time). Returns
   * the validated id so callers can inline it straight into their payload
   * write, and throws the same way `respondToFriendlyMatch`'s other guards
   * already do (BadRequestException for a bad choice, NotFoundException
   * for a nonexistent user) rather than silently defaulting.
   */
  private async assertValidPartner(
    partnerUserId: string | undefined,
    opts: { selfUserId: string; excludeUserIds: string[] },
  ): Promise<string> {
    if (!partnerUserId) {
      throw new BadRequestException(
        'A partner is required for a doubles match',
      );
    }
    if (partnerUserId === opts.selfUserId) {
      throw new BadRequestException('You cannot be your own partner');
    }
    if (opts.excludeUserIds.includes(partnerUserId)) {
      throw new BadRequestException(
        'That user is already on the other side of this match',
      );
    }
    const user = await this.prisma.user.findUnique({
      where: { id: partnerUserId },
    });
    if (!user) {
      throw new NotFoundException('Partner not found');
    }
    return partnerUserId;
  }

  /**
   * v1 §8.1 — profile "Challenge" -> Friendly Match. Posts a
   * friendly_match_proposal card into the given DM (opened/reused via the
   * existing `POST /conversations/dm`, same as coach doc §5's "Contact").
   */
  async proposeFriendlyMatch(
    conversationId: string,
    userId: string,
    dto: ProposeFriendlyMatchDto,
  ) {
    await this.conversations.assertMember(conversationId, userId);
    let proposerPartnerUserId: string | undefined;
    if (dto.format === 'doubles') {
      const memberIds =
        await this.conversations.getMemberUserIds(conversationId);
      proposerPartnerUserId = await this.assertValidPartner(dto.partnerUserId, {
        selfUserId: userId,
        excludeUserIds: memberIds,
      });
    }
    const respondBy = new Date(
      Date.now() + dto.acceptanceDeadlineHours * 3_600_000,
    );
    const payload: FriendlyMatchProposalPayload = {
      status: 'pending',
      format: dto.format,
      proposedByUserId: userId,
      respondBy: respondBy.toISOString(),
      ...(proposerPartnerUserId ? { proposerPartnerUserId } : {}),
    };
    const created = await this.prisma.message.create({
      data: {
        conversationId,
        kind: 'friendly_match_proposal',
        payload: payload as unknown as Prisma.InputJsonValue,
      },
    });
    this.broadcastMessage(created).catch(() => {});

    const memberIds = await this.conversations.getMemberUserIds(conversationId);
    for (const memberId of memberIds) {
      if (memberId === userId) continue;
      await this.notifications.notify(
        memberId,
        'challenges',
        'notif_friendly_match_proposed',
        { conversationId, messageId: created.id },
      );
    }
    return toWireMessage(created, userId);
  }

  /**
   * v1 §8.1 — the invited player accepts or declines. Only the invited
   * side may respond (the proposer can't accept their own invite); a
   * lazily-detected expired invite is rejected the same way the periodic
   * sweep would eventually mark it (see FriendlyMatchExpiryService) rather
   * than silently allowing a stale accept.
   */
  async respondToFriendlyMatch(
    conversationId: string,
    userId: string,
    messageId: string,
    accept: boolean,
    partnerUserId?: string,
  ) {
    await this.conversations.assertMember(conversationId, userId);
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
    });
    if (
      !message ||
      message.conversationId !== conversationId ||
      message.kind !== 'friendly_match_proposal'
    ) {
      throw new NotFoundException(
        'Friendly match proposal not found in this conversation',
      );
    }
    const payload = message.payload as unknown as FriendlyMatchProposalPayload;
    if (payload.proposedByUserId === userId) {
      throw new ForbiddenException(
        'The proposer cannot respond to their own invite',
      );
    }
    if (payload.status !== 'pending') {
      throw new BadRequestException('This invite is no longer pending');
    }
    if (new Date(payload.respondBy) < new Date()) {
      await this.prisma.message.update({
        where: { id: messageId },
        data: {
          payload: { ...payload, status: 'expired' },
        },
      });
      throw new BadRequestException('This invite has expired');
    }

    // Doubles extension — accepting a doubles invite requires naming your
    // own partner in the same call (decline needs none). Validated
    // against everyone already on the proposer's side.
    let responderPartnerUserId: string | undefined;
    if (accept && payload.format === 'doubles') {
      const excludeUserIds = [payload.proposedByUserId];
      if (payload.proposerPartnerUserId) {
        excludeUserIds.push(payload.proposerPartnerUserId);
      }
      responderPartnerUserId = await this.assertValidPartner(partnerUserId, {
        selfUserId: userId,
        excludeUserIds,
      });
    }

    const updated = await this.prisma.message.update({
      where: { id: messageId },
      data: {
        payload: {
          ...payload,
          status: accept ? 'accepted' : 'declined',
          respondedAt: new Date().toISOString(),
          ...(responderPartnerUserId ? { responderPartnerUserId } : {}),
        },
      },
    });
    this.broadcastMessage(updated).catch(() => {});
    await this.notifications.notify(
      payload.proposedByUserId,
      'challenges',
      accept
        ? 'notif_friendly_match_accepted'
        : 'notif_friendly_match_declined',
      { conversationId, messageId },
    );
    return toWireMessage(updated, userId);
  }

  /**
   * A dm Conversation is reused for a user pair's WHOLE relationship (see
   * ConversationsService.openOrCreateDm's own doc comment) — the same two
   * players can accumulate messages from multiple ladder challenges AND
   * ad-hoc Friendly Match invites over time, in one conversation. A later
   * friendly_match_proposal represents a fresh, deliberately fixture-less
   * engagement (v1 §8.1/§8.2) and supersedes any EARLIER ladder-fixture
   * linkage for the purpose of routing a new score report — otherwise
   * postScore() can misattribute a Friendly Match's score to a stale,
   * already-resolved ladder Fixture just because that fixture's own
   * schedule_proposal (posted by ChallengesService's accept flow, v2
   * §6.2) happens to be the most recent message that ever carried a
   * fixtureId. Only returns undefined when the friendly-match proposal is
   * genuinely more recent than the fixture-carrying message — the
   * existing ladder-via-chat flow (report through the still-current
   * schedule_proposal/score_submission for an active fixture) is
   * completely unaffected.
   */
  private async findConversationFixtureId(
    conversationId: string,
  ): Promise<string | undefined> {
    const [withFixture, latestFriendlyMatch] = await Promise.all([
      this.prisma.message.findFirst({
        where: { conversationId, fixtureId: { not: null } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.message.findFirst({
        where: { conversationId, kind: 'friendly_match_proposal' },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    if (!withFixture) return undefined;
    if (
      latestFriendlyMatch &&
      latestFriendlyMatch.createdAt > withFixture.createdAt
    ) {
      return undefined;
    }
    return withFixture.fixtureId ?? undefined;
  }
}
