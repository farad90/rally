import {
  BadRequestException,
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { reachableEntryIds } from '../engine/ladder-reach';
import { LadderRules } from '../format-rules/resolve';
import { DeadlinesService } from '../deadlines/deadlines.service';
import { ActivityService } from '../../activity/activity.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { TelegramCardPosterService } from '../../notifications/telegram-card-poster';
import { ConversationsService } from '../../chat/conversations.service';
import { MessagesService } from '../../chat/messages.service';

/**
 * The Ladder Rules Engine's challenge lifecycle (v2.3 §2.3-§2.4) — issue,
 * accept/decline, expire. Every LadderRules field is a real, enforced
 * filter here, not a decorative default (this is the load-bearing proof
 * the doc itself calls out, §13.3).
 */
@Injectable()
export class ChallengesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => DeadlinesService))
    private readonly deadlines: DeadlinesService,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
    private readonly conversations: ConversationsService,
    private readonly messages: MessagesService,
    private readonly cardPoster: TelegramCardPosterService,
  ) {}

  private async loadStageAndRules(stageId: string) {
    const stage = await this.prisma.stage.findUnique({
      where: { id: stageId },
    });
    if (!stage) throw new NotFoundException('Stage not found');
    if (stage.type !== 'ladder')
      throw new BadRequestException('Challenges only apply to ladder stages');
    return { stage, rules: stage.config as unknown as LadderRules };
  }

  private async assertMember(entryId: string, userId: string) {
    const entry = await this.prisma.entry.findUnique({
      where: { id: entryId },
    });
    if (!entry) throw new NotFoundException('Entry not found');
    if (!(entry.memberUserIds as string[]).includes(userId)) {
      throw new ForbiddenException('You are not a member of this entry');
    }
    return entry;
  }

  private async entriesOnLeaveToday(stageId: string): Promise<Set<string>> {
    const now = new Date();
    const leaves = await this.prisma.ladderLeave.findMany({
      where: { stageId, startDate: { lte: now }, endDate: { gte: now } },
    });
    return new Set(leaves.map((l) => l.entryId));
  }

  private async lastCompletedFixture(stageId: string, entryId: string) {
    return this.prisma.fixture.findFirst({
      where: {
        stageId,
        OR: [{ entryAId: entryId }, { entryBId: entryId }],
        result: { confirmedByUserId: { not: null } },
      },
      include: { result: true },
      orderBy: { updatedAt: 'desc' },
    });
  }

  private async assertNotInCooldown(
    stageId: string,
    entryId: string,
    rules: LadderRules,
  ) {
    const last = await this.lastCompletedFixture(stageId, entryId);
    if (!last?.result) return;
    const won = last.result.winnerEntryId === entryId;
    const cooldownHours = won
      ? rules.winnerCooldownHours
      : rules.loserCooldownHours;
    if (cooldownHours <= 0) return;
    const readyAt = new Date(
      last.updatedAt.getTime() + cooldownHours * 3_600_000,
    );
    if (readyAt > new Date()) {
      throw new BadRequestException(
        `This entry is in a post-match cooldown until ${readyAt.toISOString()}`,
      );
    }
  }

  private async openChallengeCount(
    stageId: string,
    entryId: string,
  ): Promise<number> {
    return this.prisma.challenge.count({
      where: {
        stageId,
        status: 'pending',
        OR: [{ challengerEntryId: entryId }, { challengedEntryId: entryId }],
      },
    });
  }

  private async rematchCountThisCycle(
    stageId: string,
    entryAId: string,
    entryBId: string,
  ): Promise<number> {
    return this.prisma.fixture.count({
      where: {
        stageId,
        result: { confirmedByUserId: { not: null } },
        OR: [
          { entryAId, entryBId },
          { entryAId: entryBId, entryBId: entryAId },
        ],
      },
    });
  }

  async getChallengeableEntries(
    stageId: string,
    entryId: string,
  ): Promise<string[]> {
    const { rules } = await this.loadStageAndRules(stageId);
    // Stage 8.9 — a withdrawn entry (registration leave, after fixtures
    // exist) is permanently excluded from reach/challengeability, same as
    // an on-leave entry is temporarily excluded. Reach distance is
    // computed among active entries only, so ranks compress dynamically
    // once a withdrawal removes someone from the reachable pool.
    const standings = await this.prisma.standingEntry.findMany({
      where: { stageId, entry: { status: 'active' } },
      orderBy: { rank: 'asc' },
    });
    const order = standings.map((s) => s.entryId);
    const onLeave = await this.entriesOnLeaveToday(stageId);

    const candidates = reachableEntryIds(
      order,
      entryId,
      rules.challengeReachUp,
      rules.challengeReachDown,
      rules.leavePlayersCountTowardReach,
      (id) => onLeave.has(id),
    );

    const eligible: string[] = [];
    for (const candidateId of candidates) {
      if (
        (await this.openChallengeCount(stageId, candidateId)) >=
        rules.maxConcurrentChallengesPerPlayer
      )
        continue;
      if (
        (await this.rematchCountThisCycle(stageId, entryId, candidateId)) >=
        rules.maxRematchesPerPairPerCycle
      )
        continue;
      if (!rules.allowConsecutiveRematches) {
        const last = await this.lastCompletedFixture(stageId, entryId);
        const lastOpponent = last
          ? last.entryAId === entryId
            ? last.entryBId
            : last.entryAId
          : null;
        if (lastOpponent === candidateId) continue;
      }
      eligible.push(candidateId);
    }
    return eligible;
  }

  async issueChallenge(
    stageId: string,
    userId: string,
    challengerEntryId: string,
    challengedEntryId: string,
  ) {
    if (challengerEntryId === challengedEntryId)
      throw new BadRequestException('An entry cannot challenge itself');
    const { rules } = await this.loadStageAndRules(stageId);
    await this.assertMember(challengerEntryId, userId);

    if (
      (await this.openChallengeCount(stageId, challengerEntryId)) >=
      rules.maxConcurrentChallengesPerPlayer
    ) {
      throw new BadRequestException(
        'You already have the maximum number of open challenges',
      );
    }
    await this.assertNotInCooldown(stageId, challengerEntryId, rules);
    await this.assertNotBlockedByDeclinePenalty(
      stageId,
      challengerEntryId,
      rules,
    );

    const eligible = await this.getChallengeableEntries(
      stageId,
      challengerEntryId,
    );
    if (!eligible.includes(challengedEntryId)) {
      throw new BadRequestException(
        'This entry is not currently challengeable (reach, leave, rematch limit, or their own concurrent-challenge cap)',
      );
    }

    const respondBy = new Date(
      Date.now() + rules.challengeResponseWindowHours * 3_600_000,
    );
    const challenge = await this.prisma.challenge.create({
      data: {
        stageId,
        challengerEntryId,
        challengedEntryId,
        status: 'pending',
        respondBy,
      },
    });
    await this.deadlines.scheduleChallengeExpiry(challenge.id, respondBy);

    const stage = await this.prisma.stage.findUniqueOrThrow({
      where: { id: stageId },
    });
    const challengeIssuedActivity = await this.activity.create({
      type: 'challengeIssued',
      payload: {
        challengeId: challenge.id,
        challengerEntryId,
        challengedEntryId,
      },
      competitionId: stage.competitionId,
    });
    await this.cardPoster.enqueueIfEligible(challengeIssuedActivity.id);
    const challenged = await this.prisma.entry.findUniqueOrThrow({
      where: { id: challengedEntryId },
    });
    for (const memberUserId of challenged.memberUserIds as string[]) {
      await this.notifications.notify(
        memberUserId,
        'challenges',
        'notif_challenge_received',
        {
          challengeId: challenge.id,
          challengerEntryId,
        },
      );
    }

    return challenge;
  }

  async respondToChallenge(
    challengeId: string,
    userId: string,
    accept: boolean,
  ) {
    const challenge = await this.prisma.challenge.findUnique({
      where: { id: challengeId },
    });
    if (!challenge) throw new NotFoundException('Challenge not found');
    if (challenge.status !== 'pending')
      throw new BadRequestException(`Challenge is already ${challenge.status}`);
    await this.assertMember(challenge.challengedEntryId, userId);

    if (!accept) {
      await this.prisma.challenge.update({
        where: { id: challengeId },
        data: { status: 'declined', respondedAt: new Date() },
      });
      return this.prisma.challenge.findUniqueOrThrow({
        where: { id: challengeId },
      });
    }

    const { rules } = await this.loadStageAndRules(challenge.stageId);
    const fixture = await this.prisma.fixture.create({
      data: {
        stageId: challenge.stageId,
        entryAId: challenge.challengerEntryId,
        entryBId: challenge.challengedEntryId,
        status: 'pending',
      },
    });
    await this.prisma.challenge.update({
      where: { id: challengeId },
      data: {
        status: 'accepted',
        respondedAt: new Date(),
        fixtureId: fixture.id,
      },
    });

    // v2.3 §2.4: ONE combined window covering both agreeing on time/place
    // AND playing — not a separate scheduling deadline. Falls through to
    // the same noShowPolicy as resultReportingWindowHours.
    const matchDeadline = new Date(
      Date.now() + rules.matchDeadlineDaysAfterAccept * 86_400_000,
    );
    await this.deadlines.scheduleMatchDeadline(fixture.id, matchDeadline);

    const stage = await this.prisma.stage.findUniqueOrThrow({
      where: { id: challenge.stageId },
    });
    const challengeAcceptedActivity = await this.activity.create({
      type: 'challengeAccepted',
      payload: {
        challengeId,
        fixtureId: fixture.id,
        challengerEntryId: challenge.challengerEntryId,
        challengedEntryId: challenge.challengedEntryId,
      },
      competitionId: stage.competitionId,
    });
    await this.cardPoster.enqueueIfEligible(challengeAcceptedActivity.id);
    const challenger = await this.prisma.entry.findUniqueOrThrow({
      where: { id: challenge.challengerEntryId },
    });
    for (const memberUserId of challenger.memberUserIds as string[]) {
      await this.notifications.notify(
        memberUserId,
        'challenges',
        'notif_challenge_accepted',
        {
          challengeId,
          fixtureId: fixture.id,
          competitionId: stage.competitionId,
        },
      );
    }

    // v2 §6.2 auto-provisioning: challenge accepted -> dm + a pending
    // schedule_proposal message, linked to the real Fixture so filling it
    // in through chat drives the actual engine (MessagesService).
    const challenged = await this.prisma.entry.findUniqueOrThrow({
      where: { id: challenge.challengedEntryId },
    });
    const challengerUserIds = challenger.memberUserIds as string[];
    const challengedUserIds = challenged.memberUserIds as string[];
    if (challengerUserIds.length === 1 && challengedUserIds.length === 1) {
      const conversation = await this.conversations.openOrCreateDmInternal(
        challengerUserIds[0],
        challengedUserIds[0],
      );
      await this.messages.postInitialScheduleProposal(
        conversation.id,
        fixture.id,
      );
    }
    // Pairs/teams (multi-member entries) don't get an auto dm this phase —
    // a plain dm only has two sides; a real group-scheduling flow for
    // doubles/team challenges is a documented fast-follow, not built here.

    return this.prisma.challenge.findUniqueOrThrow({
      where: { id: challengeId },
    });
  }

  async cancelChallenge(challengeId: string, userId: string) {
    const challenge = await this.prisma.challenge.findUnique({
      where: { id: challengeId },
    });
    if (!challenge) throw new NotFoundException('Challenge not found');
    if (challenge.status !== 'pending')
      throw new BadRequestException(`Challenge is already ${challenge.status}`);
    await this.assertMember(challenge.challengerEntryId, userId);

    await this.prisma.challenge.update({
      where: { id: challengeId },
      data: { status: 'cancelled', respondedAt: new Date() },
    });
    return this.prisma.challenge.findUniqueOrThrow({
      where: { id: challengeId },
    });
  }

  /** Called by the BullMQ deadline processor — no-op if already resolved by the time the job fires. */
  async expireIfStillPending(challengeId: string) {
    const challenge = await this.prisma.challenge.findUnique({
      where: { id: challengeId },
    });
    if (!challenge || challenge.status !== 'pending') return;
    await this.prisma.challenge.update({
      where: { id: challengeId },
      data: { status: 'expired', respondedAt: new Date() },
    });
  }

  /**
   * Stage 8.9 registration — cancels every still-pending Challenge
   * involving a withdrawing ladder entry (system-triggered, not a
   * player-initiated `cancelChallenge`, so no `userId` membership check).
   * An already-accepted challenge's Fixture, if unplayed, is voided
   * rather than walked over — a mid-ladder withdrawal isn't the same as
   * a no-show, so it doesn't award the opponent a counted win.
   */
  async withdrawFromLadder(stageId: string, entryId: string) {
    const pending = await this.prisma.challenge.findMany({
      where: {
        stageId,
        status: 'pending',
        OR: [{ challengerEntryId: entryId }, { challengedEntryId: entryId }],
      },
    });
    for (const challenge of pending) {
      await this.prisma.challenge.update({
        where: { id: challenge.id },
        data: { status: 'cancelled', respondedAt: new Date() },
      });
    }
    const accepted = await this.prisma.challenge.findMany({
      where: {
        stageId,
        status: 'accepted',
        OR: [{ challengerEntryId: entryId }, { challengedEntryId: entryId }],
      },
      include: { fixture: { include: { result: true } } },
    });
    for (const challenge of accepted) {
      if (challenge.fixture && !challenge.fixture.result) {
        await this.prisma.fixture.update({
          where: { id: challenge.fixture.id },
          data: { status: 'voided' },
        });
      }
      await this.prisma.challenge.update({
        where: { id: challenge.id },
        data: { status: 'cancelled', respondedAt: new Date() },
      });
    }
  }

  async declareLeave(
    stageId: string,
    userId: string,
    entryId: string,
    startDate: Date,
    endDate: Date,
  ) {
    const { rules } = await this.loadStageAndRules(stageId);
    await this.assertMember(entryId, userId);
    if (endDate <= startDate)
      throw new BadRequestException('endDate must be after startDate');

    const existing = await this.prisma.ladderLeave.findMany({
      where: { stageId, entryId },
    });
    const existingDays = existing.reduce(
      (sum, l) =>
        sum + (l.endDate.getTime() - l.startDate.getTime()) / 86_400_000,
      0,
    );
    const newDays = (endDate.getTime() - startDate.getTime()) / 86_400_000;
    if (existingDays + newDays > rules.leaveDaysPerCycle) {
      throw new BadRequestException(
        `This would exceed the ${rules.leaveDaysPerCycle}-day leave allowance for this cycle`,
      );
    }

    return this.prisma.ladderLeave.create({
      data: { stageId, entryId, startDate, endDate },
    });
  }

  /**
   * Stage 8 deliverable 5 — the bot's 🏖 leave toggle needs to know the
   * entry's real remaining `leaveDaysPerCycle` balance and whether it's
   * currently on leave right now. No endpoint exposed either before this
   * (only the write side, `declareLeave`, existed) — computing this
   * bot-side would mean re-deriving the same day-counting logic the
   * write path already enforces, which is exactly the kind of business-
   * logic duplication CLAUDE.md rules out. Narrow, read-only addition.
   */
  async getLeaveBalance(stageId: string, userId: string, entryId: string) {
    const { rules } = await this.loadStageAndRules(stageId);
    await this.assertMember(entryId, userId);

    const existing = await this.prisma.ladderLeave.findMany({
      where: { stageId, entryId },
    });
    const daysUsed = existing.reduce(
      (sum, l) =>
        sum + (l.endDate.getTime() - l.startDate.getTime()) / 86_400_000,
      0,
    );
    const now = new Date();
    const activeLeave = existing.find(
      (l) => l.startDate <= now && l.endDate >= now,
    );

    return {
      leaveDaysPerCycle: rules.leaveDaysPerCycle,
      daysUsed,
      daysRemaining: Math.max(0, rules.leaveDaysPerCycle - daysUsed),
      activeLeave: activeLeave
        ? { startDate: activeLeave.startDate, endDate: activeLeave.endDate }
        : null,
    };
  }

  /**
   * v2.3 §2.4 `declinePenalty` — counts declines AND auto-expiries (a
   * silent non-response is the most obvious way to duck a challenge, so it
   * counts the same as an explicit decline toward the penalty threshold;
   * a judgment call documented in BACKEND-PROGRESS.md, the doc itself only
   * discusses explicit declines).
   */
  async declineCountThisCycle(
    stageId: string,
    entryId: string,
  ): Promise<number> {
    return this.prisma.challenge.count({
      where: {
        stageId,
        challengedEntryId: entryId,
        status: { in: ['declined', 'expired'] },
      },
    });
  }

  /**
   * v2.3 §2.4 `declinePenalty` — a real disincentive against an entry that
   * keeps declining/ducking challenges once `declineCountThisCycle` reaches
   * `maxDeclinesBeforePenalty`. The doc names the two penalty kinds but
   * doesn't spell out their exact mechanics — applied, documented judgment
   * call, kept consistent with this file's existing win/loss cooldown
   * mechanism (`assertNotInCooldown`) rather than inventing a new one:
   *  - `cooldownPenalty`: blocks the offending entry from ISSUING a new
   *    challenge, using the same `loserCooldownHours` window a real match
   *    loss already imposes (treats "ducked past the threshold" as
   *    equivalent to a loss for cooldown purposes), measured from their
   *    most recent decline/expiry.
   *  - `rankingBlock`: blocks issuing any further challenge for the rest
   *    of the cycle, no time-based lift — a ladder's only path to climb is
   *    by winning a challenge you initiate, so blocking issuance is
   *    functionally a rank freeze without new StandingsService machinery.
   *  - `none` is a no-op, matching the field's own semantics.
   */
  private async assertNotBlockedByDeclinePenalty(
    stageId: string,
    entryId: string,
    rules: LadderRules,
  ) {
    if (rules.declinePenalty === 'none') return;
    const count = await this.declineCountThisCycle(stageId, entryId);
    if (count < rules.maxDeclinesBeforePenalty) return;

    if (rules.declinePenalty === 'rankingBlock') {
      throw new BadRequestException(
        `This entry has declined/ducked ${count} challenges this cycle and is blocked from issuing new challenges for the rest of the cycle`,
      );
    }

    const lastViolation = await this.prisma.challenge.findFirst({
      where: {
        stageId,
        challengedEntryId: entryId,
        status: { in: ['declined', 'expired'] },
      },
      orderBy: { respondedAt: 'desc' },
    });
    if (!lastViolation?.respondedAt || rules.loserCooldownHours <= 0) return;
    const readyAt = new Date(
      lastViolation.respondedAt.getTime() +
        rules.loserCooldownHours * 3_600_000,
    );
    if (readyAt > new Date()) {
      throw new BadRequestException(
        `This entry is in a decline-penalty cooldown until ${readyAt.toISOString()}`,
      );
    }
  }
}
