import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { SeedingService, EntryInput } from '../seeding.service';
import { StandingsService } from '../standings.service';
import { ProgressionService } from '../progression.service';
import { ChallengesService } from '../challenges/challenges.service';
import { ActivityService } from '../../activity/activity.service';
import { NotificationsService } from '../../notifications/notifications.service';
import {
  LadderRules,
  PoolRules,
  LeagueRules,
  BoxLeagueRules,
  TeamRules,
} from '../format-rules/resolve';

type CompetitionWithStages = Prisma.CompetitionGetPayload<{
  include: {
    stages: {
      include: { entries: true; fixtures: { include: { result: true } } };
    };
  };
}>;
type StageRow = CompetitionWithStages['stages'][number];
type EntryRow = StageRow['entries'][number];

export interface RegistrationConfigJson {
  mode?: 'open' | 'invite' | 'approval';
  capacity?: number;
  waitlist?: boolean;
  invitedUserIds?: string[];
  // Doubles extension — organizer-set at creation time (folded into this
  // same JSON bag, no schema change). Absent/'player' is every existing
  // competition's real, unchanged behavior; 'pair' requires exactly one
  // named partner on `join` (see `join`'s own doubles branch below).
  // `formatType: 'team'` competitions never read this — their own
  // TeamRules.teamSize governs roster size instead (see `buildEntryInput`).
  entryFormat?: 'player' | 'pair';
}

/** What a bracket-family Stage's `config` carries — mirrors
 *  `progression.service.ts`'s `BracketStageConfig`, duplicated as a
 *  read-only shape here rather than imported (that one is private to that
 *  file) — same fields, same source of truth (`Stage.config` JSON). */
interface BracketStageConfigShape {
  bracketSection?:
    'winners' | 'losers' | 'final' | 'main' | 'backdraw' | 'compass';
  compassChainIndex?: number;
}
interface BoxStageConfigShape {
  boxLeague?: boolean;
  cycleNumber?: number;
}

type FormatKind =
  'ladder' | 'bracketFamily' | 'pool' | 'teamBracket' | 'teamPool';

interface RegistrationContext {
  formatKind: FormatKind;
  currentStages: StageRow[];
  joinTargetStage: StageRow;
}

/**
 * Stage 8.9 — registration join/leave/approve/decline/invite. Composes
 * entirely on the existing five primitives via the existing
 * SeedingService/StandingsService/ProgressionService/ChallengesService —
 * no new Stage/Fixture/format-type primitives, per CLAUDE.md's "sport (and
 * format) is configuration, never code" rule: every branch below
 * dispatches on `Stage.type`/`Competition.formatType`/`Stage.config`
 * bookkeeping, never a literal format string comparison beyond that.
 */
@Injectable()
export class RegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly seeding: SeedingService,
    private readonly standings: StandingsService,
    private readonly progression: ProgressionService,
    private readonly challenges: ChallengesService,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
  ) {}

  private async loadCompetition(
    competitionId: string,
  ): Promise<CompetitionWithStages> {
    const competition = await this.prisma.competition.findUnique({
      where: { id: competitionId },
      include: {
        stages: {
          include: { entries: true, fixtures: { include: { result: true } } },
          orderBy: { order: 'asc' },
        },
      },
    });
    if (!competition) throw new NotFoundException('Competition not found');
    return competition;
  }

  private async loadCompetitionAndAssertOrganizer(
    competitionId: string,
    userId: string,
  ): Promise<CompetitionWithStages> {
    const competition = await this.loadCompetition(competitionId);
    if (competition.createdByUserId !== userId) {
      throw new ForbiddenException(
        'Only the competition organizer can do that',
      );
    }
    return competition;
  }

  private regConfig(
    competition: CompetitionWithStages,
  ): RegistrationConfigJson {
    return (competition.registrationConfig ?? {}) as RegistrationConfigJson;
  }

  /** Same dispatch a `Stage`'s type/config bookkeeping already carries —
   *  used both for the "which stage is currently open to new registrants"
   *  question (via getRegistrationContext) and for any already-known stage
   *  (approve/decline/withdrawal, where the entry names its own stage). */
  private formatKindForStage(
    competition: CompetitionWithStages,
    stage: StageRow,
  ): FormatKind {
    if (stage.type === 'ladder') return 'ladder';
    if (competition.formatType === 'team') {
      return stage.type === 'bracket' ? 'teamBracket' : 'teamPool';
    }
    if (stage.type === 'bracket') return 'bracketFamily';
    return 'pool';
  }

  private isPrimaryBracketStage(stage: StageRow): boolean {
    const config = stage.config as unknown as BracketStageConfigShape;
    if (!config.bracketSection) return true; // plain single-elim / Mini Tournament / Team bracket
    if (config.bracketSection === 'winners' || config.bracketSection === 'main')
      return true;
    if (config.bracketSection === 'compass')
      return (config.compassChainIndex ?? 0) === 0;
    return false;
  }

  private activeCountOf(stage: StageRow): number {
    return stage.entries.filter((e) => e.status === 'active').length;
  }

  /**
   * Resolves which stage(s) of a competition are currently open to new
   * registrants, and which single stage a new entrant is actually placed
   * into. For every format but Box League these are the same stage; Box
   * League's capacity is counted across every box of the current cycle,
   * but a new entrant is placed into whichever current-cycle box has the
   * fewest active entries. Returns null if the competition has no stage
   * that registration can target at all (shouldn't happen for a real
   * competition, but a Custom competition's stages[0] could in principle
   * be a type this doesn't recognize).
   */
  private getRegistrationContext(
    competition: CompetitionWithStages,
  ): RegistrationContext | null {
    const stages = competition.stages;

    if (competition.formatType === 'box') {
      const boxStages = stages.filter(
        (s) => (s.config as unknown as BoxStageConfigShape).boxLeague === true,
      );
      if (boxStages.length === 0) return null;
      const currentCycle = Math.max(
        ...boxStages.map(
          (s) => (s.config as unknown as BoxStageConfigShape).cycleNumber ?? 1,
        ),
      );
      const currentBoxes = boxStages.filter(
        (s) =>
          ((s.config as unknown as BoxStageConfigShape).cycleNumber ?? 1) ===
          currentCycle,
      );
      const joinTargetStage = [...currentBoxes].sort(
        (a, b) => this.activeCountOf(a) - this.activeCountOf(b),
      )[0];
      return {
        formatKind: 'pool',
        currentStages: currentBoxes,
        joinTargetStage,
      };
    }

    let joinTargetStage: StageRow | undefined;
    if (competition.formatType === 'ladder') {
      joinTargetStage = stages.find((s) => s.type === 'ladder');
    } else if (competition.formatType === 'bracket') {
      joinTargetStage = stages.find(
        (s) => s.type === 'bracket' && this.isPrimaryBracketStage(s),
      );
    } else if (competition.formatType === 'team') {
      joinTargetStage = stages.find(
        (s) => s.type === 'bracket' || s.type === 'pool',
      );
    } else if (competition.formatType === 'custom') {
      joinTargetStage = [...stages].sort((a, b) => a.order - b.order)[0];
    } else {
      // league / pool (roundRobin, groupKnockout, swiss)
      joinTargetStage = stages.find((s) => s.order === 0) ?? stages[0];
    }
    if (!joinTargetStage) return null;
    return {
      formatKind: this.formatKindForStage(competition, joinTargetStage),
      currentStages: [joinTargetStage],
      joinTargetStage,
    };
  }

  private findMyEntry(
    context: RegistrationContext,
    userId: string,
  ): EntryRow | undefined {
    return context.currentStages
      .flatMap((s) => s.entries)
      .find((e) => (e.memberUserIds as string[]).includes(userId));
  }

  /** Read-only mirror of `SeedingService.fillBracketByeIfAvailable`'s
   *  "is there a safe bye slot" check, over the Stage's already-fetched
   *  `fixtures` — used to decide open/waitlist/reject before attempting
   *  the real (mutating) fill, without a second round trip. */
  private hasOpenBracketBye(stage: StageRow): boolean {
    const round1 = stage.fixtures
      .filter((f) => f.round === 1 && f.parentFixtureId === null)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const byeIndex = round1.findIndex(
      (f) =>
        f.status === 'walkover' &&
        ((f.entryAId && !f.entryBId) || (!f.entryAId && f.entryBId)),
    );
    if (byeIndex === -1) return false;
    const round2 = stage.fixtures
      .filter((f) => f.round === 2 && f.parentFixtureId === null)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    if (round2.length === 0) return true; // only one round — nothing downstream to worry about
    const downstream = round2[Math.floor(byeIndex / 2)];
    return !downstream?.result;
  }

  private hasCapacity(
    competition: CompetitionWithStages,
    context: RegistrationContext,
  ): boolean {
    if (
      context.formatKind === 'bracketFamily' ||
      context.formatKind === 'teamBracket'
    ) {
      return this.hasOpenBracketBye(context.joinTargetStage);
    }
    const reg = this.regConfig(competition);
    if (reg.capacity == null) return true;
    const totalActive = context.currentStages.reduce(
      (sum, s) => sum + this.activeCountOf(s),
      0,
    );
    return totalActive < reg.capacity;
  }

  /** Generates the newly-`active` entry's fixtures/standing per its
   *  stage's structural shape — the one place a join (or an approval /
   *  waitlist promotion, which are just a later activation of the same
   *  entry) branches by format. Throws (and the caller must roll the
   *  entry back to `withdrawn`) if a bracket-family bye slot vanished
   *  between the capacity check and this call (a rare race, not the
   *  common path). */
  private async backfillEntry(
    competition: CompetitionWithStages,
    stage: StageRow,
    entry: EntryRow,
  ) {
    const formatKind = this.formatKindForStage(competition, stage);
    if (formatKind === 'ladder') {
      const rules = stage.config as unknown as LadderRules;
      await this.standings.insertLateJoinEntry(
        stage.id,
        entry.id,
        rules.lateJoinPolicy,
        entry.rating,
      );
      return;
    }
    if (formatKind === 'pool') {
      const rules = stage.config as unknown as
        PoolRules | LeagueRules | BoxLeagueRules;
      await this.seeding.addEntryToPoolStage(stage.id, entry.id, rules.legs);
      return;
    }
    if (formatKind === 'teamPool') {
      await this.seeding.addTeamEntryToPoolStage(
        stage.id,
        entry.id,
        stage.config as unknown as TeamRules,
      );
      return;
    }
    // bracketFamily / teamBracket
    const filled = await this.seeding.fillBracketByeIfAvailable(
      stage.id,
      entry.id,
    );
    if (!filled) {
      await this.prisma.entry.update({
        where: { id: entry.id },
        data: { status: 'withdrawn' },
      });
      throw new BadRequestException(
        'This draw filled up before your registration could complete — try again or ask the organizer',
      );
    }
    if (formatKind === 'teamBracket') {
      const tie = await this.prisma.fixture.findFirstOrThrow({
        where: {
          stageId: stage.id,
          round: 1,
          parentFixtureId: null,
          OR: [{ entryAId: entry.id }, { entryBId: entry.id }],
        },
      });
      await this.seeding.createRubbersForExistingTie(
        stage.id,
        tie,
        stage.config as unknown as TeamRules,
      );
    }
  }

  private async postJoinedActivity(
    competition: CompetitionWithStages,
    entry: EntryRow,
  ) {
    await this.activity.create({
      type: 'tournamentRegistration',
      payload: { entryId: entry.id },
      competitionId: competition.id,
    });
    await this.notifications.notify(
      competition.createdByUserId,
      'competitions',
      'notif_registration_joined',
      { competitionId: competition.id, entryId: entry.id },
    );
  }

  private async notifyEntryMembers(
    entry: EntryRow,
    category: 'competitions',
    templateKey: string,
    params: Record<string, unknown>,
  ) {
    for (const userId of entry.memberUserIds as string[]) {
      await this.notifications.notify(userId, category, templateKey, params);
    }
  }

  /**
   * Doubles/Team extension — validates the extra roster members a join
   * needs beyond the caller themself: exactly `expectedCount` of them,
   * all distinct real users (never the caller, never each other), and
   * none already holding a live (non-withdrawn) Entry anywhere in this
   * SAME competition (can't drag in a teammate who's already registered
   * solo or on another pair/team here).
   */
  private async validateExtraRosterMembers(
    competition: CompetitionWithStages,
    userId: string,
    extraUserIds: string[],
    expectedCount: number,
  ): Promise<void> {
    if (extraUserIds.length !== expectedCount) {
      throw new BadRequestException(
        expectedCount === 1
          ? 'This competition requires exactly one partner to join'
          : `This competition requires exactly ${expectedCount} teammates to join`,
      );
    }
    const unique = new Set(extraUserIds);
    if (unique.size !== extraUserIds.length || unique.has(userId)) {
      throw new BadRequestException(
        'Partners/teammates must be distinct real users, never yourself twice',
      );
    }
    const alreadyRegistered = new Set(
      competition.stages
        .flatMap((s) => s.entries)
        .filter((e) => e.status !== 'withdrawn')
        .flatMap((e) => e.memberUserIds as string[]),
    );
    for (const id of extraUserIds) {
      if (alreadyRegistered.has(id)) {
        throw new ConflictException(
          'One of your partners/teammates is already registered in this competition',
        );
      }
    }
    const users = await this.prisma.user.findMany({
      where: { id: { in: extraUserIds } },
    });
    if (users.length !== extraUserIds.length) {
      throw new NotFoundException('One or more partners/teammates not found');
    }
  }

  /**
   * Doubles/Team extension — decides what kind of Entry a `join` call
   * should create, purely by dispatching on `Competition.formatType`/the
   * organizer's own `registrationConfig.entryFormat` (never a hardcoded
   * `type: 'player'` the way this used to be) — a `team` competition's
   * roster size comes from its own already-stored `TeamRules.teamSize`,
   * a `pair`-format competition always needs exactly one partner, and
   * every other competition is completely unchanged (0 extra members).
   */
  private async buildEntryInput(
    competition: CompetitionWithStages,
    context: RegistrationContext,
    userId: string,
    extraUserIds: string[],
  ): Promise<EntryInput> {
    if (competition.formatType === 'team') {
      const rules = context.joinTargetStage.config as unknown as TeamRules;
      await this.validateExtraRosterMembers(
        competition,
        userId,
        extraUserIds,
        Math.max(rules.teamSize - 1, 0),
      );
      return { type: 'team', memberUserIds: [userId, ...extraUserIds] };
    }
    const reg = this.regConfig(competition);
    if (reg.entryFormat === 'pair') {
      await this.validateExtraRosterMembers(
        competition,
        userId,
        extraUserIds,
        1,
      );
      return { type: 'pair', memberUserIds: [userId, ...extraUserIds] };
    }
    return { type: 'player', memberUserIds: [userId] };
  }

  async join(
    competitionId: string,
    userId: string,
    partnerUserIds: string[] = [],
  ) {
    const competition = await this.loadCompetition(competitionId);
    const context = this.getRegistrationContext(competition);
    if (!context) {
      throw new BadRequestException(
        'This competition has no stage open for registration',
      );
    }
    const existing = this.findMyEntry(context, userId);
    if (existing && existing.status !== 'withdrawn') {
      throw new ConflictException(
        `You are already ${existing.status} in this competition`,
      );
    }

    const reg = this.regConfig(competition);
    const mode = reg.mode ?? 'open';
    if (mode === 'invite' && !(reg.invitedUserIds ?? []).includes(userId)) {
      throw new ForbiddenException(
        'This competition is invite-only — ask the organizer to invite you',
      );
    }

    const entryInput = await this.buildEntryInput(
      competition,
      context,
      userId,
      partnerUserIds,
    );

    if (mode === 'approval') {
      const entry = await this.prisma.entry.create({
        data: {
          stageId: context.joinTargetStage.id,
          type: entryInput.type,
          memberUserIds: entryInput.memberUserIds,
          status: 'pending',
        },
      });
      await this.notifications.notify(
        competition.createdByUserId,
        'competitions',
        'notif_registration_requested',
        { competitionId: competition.id, entryId: entry.id },
      );
      return entry;
    }

    if (this.hasCapacity(competition, context)) {
      const entry = await this.prisma.entry.create({
        data: {
          stageId: context.joinTargetStage.id,
          type: entryInput.type,
          memberUserIds: entryInput.memberUserIds,
          status: 'active',
        },
      });
      await this.backfillEntry(competition, context.joinTargetStage, entry);
      await this.postJoinedActivity(competition, entry);
      return entry;
    }
    if (reg.waitlist) {
      return this.prisma.entry.create({
        data: {
          stageId: context.joinTargetStage.id,
          type: entryInput.type,
          memberUserIds: entryInput.memberUserIds,
          status: 'waitlisted',
        },
      });
    }
    throw new BadRequestException('This competition is at capacity');
  }

  async leave(competitionId: string, userId: string) {
    const competition = await this.loadCompetition(competitionId);
    const context = this.getRegistrationContext(competition);
    if (!context) throw new NotFoundException('Registration not found');
    const entry = this.findMyEntry(context, userId);
    if (!entry || entry.status === 'withdrawn') {
      throw new BadRequestException(
        'You are not registered for this competition',
      );
    }
    const stage = context.currentStages.find((s) => s.id === entry.stageId)!;
    const wasActive = entry.status === 'active';

    await this.prisma.entry.update({
      where: { id: entry.id },
      data: { status: 'withdrawn' },
    });

    if (wasActive) {
      const formatKind = this.formatKindForStage(competition, stage);
      if (formatKind === 'ladder') {
        await this.challenges.withdrawFromLadder(stage.id, entry.id);
      } else {
        await this.progression.withdrawEntryFixtures(stage.id, entry.id);
      }
    }

    const reg = this.regConfig(competition);
    if (reg.waitlist) {
      await this.promoteFromWaitlist(competition, stage);
    }
    return { status: 'withdrawn' as const };
  }

  private async promoteFromWaitlist(
    competition: CompetitionWithStages,
    stage: StageRow,
  ) {
    const formatKind = this.formatKindForStage(competition, stage);
    if (
      (formatKind === 'bracketFamily' || formatKind === 'teamBracket') &&
      !this.hasOpenBracketBye(stage)
    ) {
      return; // withdrawal was mid-draw (a walkover, not a reopened bye) — nowhere to place a promotion
    }
    const waitlisted = [...stage.entries]
      .filter((e) => e.status === 'waitlisted')
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const next = waitlisted[0];
    if (!next) return;

    await this.prisma.entry.update({
      where: { id: next.id },
      data: { status: 'active' },
    });
    await this.backfillEntry(competition, stage, next);
    await this.postJoinedActivity(competition, next);
    await this.notifyEntryMembers(
      next,
      'competitions',
      'notif_waitlist_promoted',
      {
        competitionId: competition.id,
      },
    );
  }

  async approve(
    competitionId: string,
    entryId: string,
    organizerUserId: string,
  ) {
    const competition = await this.loadCompetitionAndAssertOrganizer(
      competitionId,
      organizerUserId,
    );
    const entry = competition.stages
      .flatMap((s) => s.entries)
      .find((e) => e.id === entryId);
    if (!entry) throw new NotFoundException('Registration request not found');
    if (entry.status !== 'pending') {
      throw new BadRequestException(`Entry is ${entry.status}, not pending`);
    }
    const stage = competition.stages.find((s) => s.id === entry.stageId)!;

    await this.prisma.entry.update({
      where: { id: entryId },
      data: { status: 'active' },
    });
    await this.backfillEntry(competition, stage, entry);
    await this.postJoinedActivity(competition, entry);
    await this.notifyEntryMembers(
      entry,
      'competitions',
      'notif_registration_approved',
      {
        competitionId,
      },
    );
    return this.prisma.entry.findUniqueOrThrow({ where: { id: entryId } });
  }

  async decline(
    competitionId: string,
    entryId: string,
    organizerUserId: string,
  ) {
    const competition = await this.loadCompetitionAndAssertOrganizer(
      competitionId,
      organizerUserId,
    );
    const entry = competition.stages
      .flatMap((s) => s.entries)
      .find((e) => e.id === entryId);
    if (!entry) throw new NotFoundException('Registration request not found');
    if (entry.status !== 'pending') {
      throw new BadRequestException(`Entry is ${entry.status}, not pending`);
    }
    await this.prisma.entry.update({
      where: { id: entryId },
      data: { status: 'withdrawn' },
    });
    await this.notifyEntryMembers(
      entry,
      'competitions',
      'notif_registration_declined',
      {
        competitionId,
      },
    );
    return { status: 'withdrawn' as const };
  }

  async invite(
    competitionId: string,
    targetUserId: string,
    organizerUserId: string,
  ) {
    const competition = await this.loadCompetitionAndAssertOrganizer(
      competitionId,
      organizerUserId,
    );
    const reg = this.regConfig(competition);
    const invited = new Set(reg.invitedUserIds ?? []);
    invited.add(targetUserId);
    const nextReg: RegistrationConfigJson = {
      ...reg,
      invitedUserIds: [...invited],
    };
    await this.prisma.competition.update({
      where: { id: competitionId },
      data: { registrationConfig: nextReg as unknown as Prisma.InputJsonValue },
    });
    return nextReg;
  }
}
