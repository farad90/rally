import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, StageType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SeedingService } from './seeding.service';
import { resolveFormatRulesConfig } from './format-rules/resolve';
import { TeamEntryShapeDefault } from './format-rules/team-rules';
import {
  defaultScoringFormat,
  ScoringFormatConfig,
} from './format-rules/scoring-format';
import { CreateCompetitionDto } from './dto/create-competition.dto';
import { SportId } from './format-rules/types';
import { ActivityService } from '../activity/activity.service';
import { TelegramCharterPosterService } from '../notifications/telegram-charter-poster';
import { BoxRolloverService } from './box-rollover/box-rollover.service';
import { BoxLeagueRules } from './format-rules/box-league-rules';
import { PoolRules } from './format-rules/pool-rules';
import { arrangeManualGroups } from './engine/manual-groups';
import { EntryInput } from './seeding.service';
import { ProfileVisibilityService } from '../social/profile-visibility.service';
import { CommunitiesService } from '../communities/communities.service';
import { GuestPlayersService } from '../guest-players/guest-players.service';
import { ActivityCardData } from '../activity/activity.service';
import { initialsFor } from '../common/user-derived';

@Injectable()
export class CompetitionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly seeding: SeedingService,
    private readonly activity: ActivityService,
    private readonly charterPoster: TelegramCharterPosterService,
    private readonly boxRollover: BoxRolloverService,
    private readonly profileVisibility: ProfileVisibilityService,
    private readonly communities: CommunitiesService,
    private readonly guestPlayers: GuestPlayersService,
  ) {}

  /**
   * Group + knockout draws: a hand-made draw must place every entry in a
   * real group of at least two, and "neighbouring groups meet first" only
   * makes sense with one qualifier from a power-of-two number of groups.
   */
  private assertGroupDraw(rules: PoolRules, entries: EntryInput[]) {
    if (rules.variant !== 'groupKnockout') return;
    const groups = rules.numberOfGroups;
    if (entries.some((e) => e.group !== undefined)) {
      if (!groups) {
        throw new BadRequestException(
          'Entries carry groups but numberOfGroups is not set',
        );
      }
      try {
        const { groups: placed } = arrangeManualGroups(entries, groups);
        const smallest = Math.min(...placed.map((g) => g.length));
        if (rules.advancingPerGroup && rules.advancingPerGroup > smallest) {
          throw new Error(
            `advancingPerGroup (${rules.advancingPerGroup}) is larger than the smallest group (${smallest})`,
          );
        }
      } catch (e) {
        throw new BadRequestException((e as Error).message);
      }
    }
    if (rules.knockoutPairing === 'adjacentGroups') {
      const n = groups ?? 0;
      if (rules.advancingPerGroup !== 1 || n < 2 || (n & (n - 1)) !== 0) {
        throw new BadRequestException(
          'Neighbouring groups can meet first only with one qualifier per group and 2, 4, 8, ... groups',
        );
      }
    }
  }

  async create(userId: string, dto: CreateCompetitionDto) {
    const sport = await this.prisma.sportConfig.findUnique({
      where: { id: dto.sportId },
    });
    if (!sport) throw new NotFoundException(`Unknown sportId '${dto.sportId}'`);

    // Phase 2 (Community Founder/Admin permissions) — a real, previously-
    // missing authorization check. Every other content-creation service
    // in this codebase already gates on a community permission before
    // this phase; competition creation never did (confirmed via grep
    // across the whole competitions/ directory before writing this),
    // meaning any authenticated user could create a competition under any
    // community by just supplying its id. A competition with no
    // `communityId` (a standalone competition) needs no community
    // permission — unchanged, covers both `create()`'s own direct path
    // and `createCustom()` below, which shares this same `dto.communityId`.
    if (dto.communityId) {
      await this.communities.assertPermission(
        dto.communityId,
        userId,
        'manage_competitions',
      );
    }

    if (dto.formatType === 'custom') {
      return this.createCustom(userId, dto, sport.id as SportId);
    }

    const teamShape =
      dto.formatType === 'team'
        ? ((sport.entryShapes as Record<string, unknown>)?.team as
            TeamEntryShapeDefault | undefined)
        : undefined;
    const formatRulesConfig = resolveFormatRulesConfig(
      dto.formatType,
      dto.formatRulesConfig ?? {},
      teamShape,
    );
    const scoringFormatConfig: ScoringFormatConfig = {
      ...defaultScoringFormat(dto.sportId as SportId),
      ...(dto.scoringFormatConfig as Partial<ScoringFormatConfig> | undefined),
    } as ScoringFormatConfig;

    // A ladder is player-driven (each side sends/accepts its own
    // challenge), which someone without an account cannot do.
    if (dto.formatType === 'ladder') this.assertNoGuests(dto);
    const entries = await this.guestPlayers.resolveEntries(userId, dto.entries);
    // Checked before anything is written: a refused draw must not leave a
    // half-made competition behind.
    if (dto.formatType === 'pool') {
      this.assertGroupDraw(formatRulesConfig as PoolRules, entries);
    }

    const competition = await this.prisma.competition.create({
      data: {
        communityId: dto.communityId,
        listed: dto.listed ?? Boolean(dto.communityId),
        sportId: dto.sportId,
        name: dto.name,
        formatType: dto.formatType,
        createdByUserId: userId,
        formatRulesConfig:
          formatRulesConfig as unknown as Prisma.InputJsonValue,
        scoringFormatConfig:
          scoringFormatConfig as unknown as Prisma.InputJsonValue,
        divisionConfig: (dto.divisionConfig ?? {}) as Prisma.InputJsonValue,
        registrationConfig: (dto.registrationConfig ??
          {}) as Prisma.InputJsonValue,
        schedulingConfig: (dto.schedulingConfig ?? {}) as Prisma.InputJsonValue,
        rankingConfig: (dto.rankingConfig ?? {}) as Prisma.InputJsonValue,
        venuesConfig: (dto.venuesConfig ?? {}) as Prisma.InputJsonValue,
        officialsConfig: (dto.officialsConfig ?? {}) as Prisma.InputJsonValue,
        statisticsConfig: (dto.statisticsConfig ?? {}) as Prisma.InputJsonValue,
      },
    });

    let stageId: string;
    if (dto.formatType === 'ladder') {
      stageId = await this.seeding.seedLadder(
        competition.id,
        entries,
        formatRulesConfig as never,
      );
    } else if (dto.formatType === 'bracket') {
      stageId = await this.seeding.seedBracket(
        competition.id,
        entries,
        formatRulesConfig as never,
      );
    } else if (dto.formatType === 'league') {
      stageId = await this.seeding.seedLeague(
        competition.id,
        entries,
        formatRulesConfig as never,
      );
    } else if (dto.formatType === 'box') {
      const stageIds = await this.seeding.seedBoxLeague(
        competition.id,
        entries,
        formatRulesConfig as never,
      );
      stageId = stageIds[0];
      const boxRules = formatRulesConfig as unknown as BoxLeagueRules;
      await this.boxRollover.scheduleCycleEnd(
        competition.id,
        1,
        new Date(Date.now() + boxRules.cycleLengthDays * 86_400_000),
      );
    } else if (dto.formatType === 'team') {
      stageId = await this.seeding.seedTeam(
        competition.id,
        entries,
        formatRulesConfig as never,
      );
    } else {
      stageId = await this.seeding.seedPool(
        competition.id,
        entries,
        formatRulesConfig as never,
      );
    }

    // v2.3 §3 — the charter is published the moment an organizer finalizes
    // a competition's configuration, which is exactly this create() call
    // (there's no separate "publish" step in the engine). payload is empty:
    // unlike matchResult/challenge cards, the charter has no per-event
    // facts to snapshot — charter.service.ts resolves it live from the
    // Competition row itself every time it's rendered.
    const charterActivity = await this.activity.create({
      type: 'charterPublished',
      payload: {},
      competitionId: competition.id,
    });
    await this.charterPoster.enqueueIfEligible(
      charterActivity.id,
      competition.id,
    );

    return this.getById(competition.id, stageId);
  }

  private assertNoGuests(dto: CreateCompetitionDto) {
    if (dto.entries.some((e) => e.guests?.length)) {
      throw new BadRequestException(
        'Ladder competitions need every player to have an account — players send and accept their own challenges',
      );
    }
  }

  /**
   * `formatType: 'custom'` (v2.4 §7) — the organizer composes the stage
   * graph directly. Only `stages[0]` is seeded with real entries/fixtures
   * here; later stages are placeholders + a `ProgressionRule` linking them,
   * populated once the prior stage's condition is met (an organizer-
   * triggered advance step — a fast-follow beyond creation, same pattern
   * Group+Knockout already uses for its knockout phase). `swiss` stage
   * type resolves through the `pool` config family (`variant: 'swiss'`) —
   * there's no separate top-level Swiss ruleset, per resolve.ts.
   */
  private async createCustom(
    userId: string,
    dto: CreateCompetitionDto,
    sportId: SportId,
  ) {
    if (!dto.stages || dto.stages.length === 0) {
      throw new BadRequestException(
        'formatType "custom" requires at least one stage in `stages`',
      );
    }

    const scoringFormatConfig: ScoringFormatConfig = {
      ...defaultScoringFormat(sportId),
      ...(dto.scoringFormatConfig as Partial<ScoringFormatConfig> | undefined),
    } as ScoringFormatConfig;

    if (dto.stages.some((s) => s.type === 'ladder')) this.assertNoGuests(dto);
    const entries = await this.guestPlayers.resolveEntries(userId, dto.entries);

    const competition = await this.prisma.competition.create({
      data: {
        communityId: dto.communityId,
        listed: dto.listed ?? Boolean(dto.communityId),
        sportId: dto.sportId,
        name: dto.name,
        formatType: 'custom',
        createdByUserId: userId,
        formatRulesConfig: {},
        scoringFormatConfig:
          scoringFormatConfig as unknown as Prisma.InputJsonValue,
        divisionConfig: (dto.divisionConfig ?? {}) as Prisma.InputJsonValue,
        registrationConfig: (dto.registrationConfig ??
          {}) as Prisma.InputJsonValue,
        schedulingConfig: (dto.schedulingConfig ?? {}) as Prisma.InputJsonValue,
        rankingConfig: (dto.rankingConfig ?? {}) as Prisma.InputJsonValue,
        venuesConfig: (dto.venuesConfig ?? {}) as Prisma.InputJsonValue,
        officialsConfig: (dto.officialsConfig ?? {}) as Prisma.InputJsonValue,
        statisticsConfig: (dto.statisticsConfig ?? {}) as Prisma.InputJsonValue,
      },
    });

    const resolveStageConfig = (
      type: StageType,
      config: Record<string, unknown> = {},
    ) => {
      if (type === 'ladder') return resolveFormatRulesConfig('ladder', config);
      if (type === 'bracket')
        return resolveFormatRulesConfig('bracket', config);
      // 'pool' and 'swiss' both resolve through the pool family.
      return resolveFormatRulesConfig('pool', {
        ...config,
        variant: type === 'swiss' ? 'swiss' : (config.variant ?? 'roundRobin'),
      });
    };

    const first = dto.stages[0];
    const firstConfig = resolveStageConfig(first.type, first.config);
    let firstStageId: string;
    if (first.type === 'ladder') {
      firstStageId = await this.seeding.seedLadder(
        competition.id,
        entries,
        firstConfig as never,
      );
    } else if (first.type === 'bracket') {
      firstStageId = await this.seeding.seedBracket(
        competition.id,
        entries,
        firstConfig as never,
      );
    } else {
      firstStageId = await this.seeding.seedPool(
        competition.id,
        entries,
        firstConfig as never,
      );
    }

    let previousStageId = firstStageId;
    for (let i = 1; i < dto.stages.length; i++) {
      const spec = dto.stages[i];
      const config = resolveStageConfig(spec.type, spec.config);
      const stage = await this.prisma.stage.create({
        data: {
          competitionId: competition.id,
          type: spec.type,
          order: i,
          config: config as unknown as Prisma.InputJsonValue,
        },
      });
      await this.prisma.progressionRule.create({
        data: {
          fromStageId: previousStageId,
          fromCondition: (spec.fromCondition ?? {
            type: 'winner-advances',
          }) as Prisma.InputJsonValue,
          toStageId: stage.id,
          toAction: 'customComposition',
        },
      });
      previousStageId = stage.id;
    }

    const charterActivity = await this.activity.create({
      type: 'charterPublished',
      payload: {},
      competitionId: competition.id,
    });
    await this.charterPoster.enqueueIfEligible(
      charterActivity.id,
      competition.id,
    );

    return this.getById(competition.id, firstStageId);
  }

  /**
   * `viewerUserId` is `undefined` for internal call sites (e.g. `create()`
   * returning the organizer's own just-created competition — never needs
   * gating) vs. explicitly `null`/a real id for the public
   * `GET /competitions/:id` route, which DOES need gating — see
   * `redactFixtureResultsForPrivacy` below (Phase 5 item 4). This mirrors
   * `assertViewable`'s own community-level gate, just at the per-fixture,
   * per-participant level on top of it.
   */
  async getById(
    id: string,
    highlightStageId?: string,
    viewerUserId?: string | null,
  ) {
    const competition = await this.prisma.competition.findUnique({
      where: { id },
      include: {
        stages: {
          include: {
            entries: { orderBy: [{ seed: 'asc' }, { createdAt: 'asc' }] },
            // The same order the progression engine uses, so a client can
            // draw a bracket from the array as it arrives.
            fixtures: {
              include: { result: true },
              orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            },
            standingEntries: { orderBy: { rank: 'asc' } },
          },
          orderBy: { order: 'asc' },
        },
      },
    });
    if (!competition) throw new NotFoundException('Competition not found');
    if (viewerUserId !== undefined) {
      await this.redactFixtureResultsForPrivacy(competition, viewerUserId);
    }
    await this.attachPeople(competition);
    return { ...competition, initialStageId: highlightStageId };
  }

  /**
   * `entry.people`: who is in each entry, in display order (members first,
   * then guests), so a viewer who only has the entry — a share link, no
   * account — can still show names and photos. Public basics only: a guest's
   * phone number is never selected here.
   */
  private async attachPeople(competition: {
    stages: Array<{ entries: Array<Record<string, unknown>> }>;
  }) {
    const ids = (value: unknown): string[] =>
      Array.isArray(value)
        ? value.filter((v): v is string => typeof v === 'string')
        : [];
    const entries = competition.stages.flatMap((s) => s.entries);
    const userIds = [...new Set(entries.flatMap((e) => ids(e.memberUserIds)))];
    const guestIds = [
      ...new Set(entries.flatMap((e) => ids(e.guestPlayerIds))),
    ];
    const [users, guests] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: userIds } },
        select: {
          id: true,
          name: true,
          initials: true,
          tone: true,
          avatarUrl: true,
        },
      }),
      this.prisma.guestPlayer.findMany({
        where: { id: { in: guestIds } },
        select: { id: true, name: true, nameEn: true, avatarUrl: true },
      }),
    ]);
    const userById = new Map(users.map((u) => [u.id, u]));
    const guestById = new Map(guests.map((g) => [g.id, g]));
    for (const entry of entries) {
      entry.people = [
        ...ids(entry.memberUserIds).flatMap((id) => {
          const u = userById.get(id);
          return u
            ? [
                {
                  name: u.name,
                  initials: u.initials,
                  tone: u.tone,
                  avatarUrl: u.avatarUrl,
                  guest: false,
                },
              ]
            : [];
        }),
        ...ids(entry.guestPlayerIds).flatMap((id) => {
          const g = guestById.get(id);
          return g
            ? [
                {
                  name: g.name,
                  nameEn: g.nameEn,
                  initials: initialsFor(g.name),
                  tone: 'guest',
                  avatarUrl: g.avatarUrl,
                  guest: true,
                  guestPlayerId: g.id,
                },
              ]
            : [];
        }),
      ];
    }
  }

  /** Whoever entered or confirmed a score already knows it. */
  private wroteResult(result: unknown, viewerUserId: string | null) {
    if (!viewerUserId) return false;
    const r = result as {
      reportedByUserId?: string | null;
      confirmedByUserId?: string | null;
    };
    return (
      r.reportedByUserId === viewerUserId ||
      r.confirmedByUserId === viewerUserId
    );
  }

  /**
   * Phase 5 item 4 — real fixture-level result-visibility gating. The
   * competition-level `assertViewable` gate (below) already handles the
   * coarser "is this whole competition even readable" question (public/no
   * community -> anyone; private community -> organizer or active
   * member). This is the finer-grained gate on top: even within a
   * readable competition, an individual PRIVATE-PROFILE participant's
   * own result should not leak to a stranger who is neither following
   * them nor sharing an active community membership with them — the same
   * rule `ProfileVisibilityService.canViewParticipantResult` already
   * enforces for the profile screen, applied per-fixture here so a
   * result isn't independently more/less visible than the profile screen
   * would show for that same participant, however the request enters.
   *
   * Mutates `result` to `null` in place on any fixture the viewer fails
   * the gate for. Batches: collects every distinct participant id across
   * every fixture-with-a-result first, resolves which are private-profile
   * in one query, and only runs the (Follow / shared-membership) check
   * per DISTINCT private participant — not per fixture — since the same
   * two players often appear across many fixtures (ladder, round robin).
   */
  private async redactFixtureResultsForPrivacy(
    competition: {
      id: string;
      stages: Array<{
        entries: Array<{ id: string; memberUserIds: Prisma.JsonValue }>;
        fixtures: Array<{
          entryAId: string | null;
          entryBId: string | null;
          result: unknown;
        }>;
      }>;
    },
    viewerUserId: string | null,
  ): Promise<void> {
    const entryMembers = new Map<string, string[]>();
    for (const stage of competition.stages) {
      for (const entry of stage.entries) {
        entryMembers.set(entry.id, (entry.memberUserIds as string[]) ?? []);
      }
    }

    const participantIds = new Set<string>();
    for (const stage of competition.stages) {
      for (const fixture of stage.fixtures) {
        if (!fixture.result) continue;
        for (const entryId of [fixture.entryAId, fixture.entryBId]) {
          if (!entryId) continue;
          for (const uid of entryMembers.get(entryId) ?? []) {
            participantIds.add(uid);
          }
        }
      }
    }
    if (!participantIds.size) return;

    const users = await this.prisma.user.findMany({
      where: { id: { in: [...participantIds] } },
      select: { id: true, profileVisibility: true },
    });
    const privateIds = new Set(
      users.filter((u) => u.profileVisibility === 'private').map((u) => u.id),
    );
    if (!privateIds.size) return; // nothing private on this competition — nothing to gate

    const allowedCache = new Map<string, boolean>();
    for (const uid of privateIds) {
      allowedCache.set(
        uid,
        await this.profileVisibility.canViewParticipantResult(
          viewerUserId,
          uid,
          competition.id,
        ),
      );
    }

    for (const stage of competition.stages) {
      for (const fixture of stage.fixtures) {
        if (!fixture.result) continue;
        if (this.wroteResult(fixture.result, viewerUserId)) continue;
        const memberIds = [fixture.entryAId, fixture.entryBId]
          .filter((v): v is string => Boolean(v))
          .flatMap((entryId) => entryMembers.get(entryId) ?? []);
        const blocked = memberIds.some(
          (uid) => privateIds.has(uid) && !allowedCache.get(uid),
        );
        if (blocked) (fixture as { result: unknown }).result = null;
      }
    }
  }

  /**
   * Roadmap V2 follow-up — the "browse/discover competitions" list that
   * never existed (`src/components/competition.tsx`'s own doc comment
   * flagged this exact gap since Stage 7.5: "no real competition-
   * discovery/search endpoint"). Same visibility rule as `assertViewable`
   * below, applied as a list filter instead of a per-id check: a
   * standalone (no-community) or public-community competition is always
   * discoverable; a private-community one only for an active member.
   */
  async list(
    viewerUserId: string | null,
    opts: { q?: string; sportId?: string; communityId?: string } = {},
  ) {
    let myCommunityIds: string[] = [];
    if (viewerUserId) {
      const memberships = await this.prisma.membership.findMany({
        where: { userId: viewerUserId, status: 'active' },
        select: { communityId: true },
      });
      myCommunityIds = memberships.map((m) => m.communityId);
    }

    return this.prisma.competition.findMany({
      where: {
        ...(opts.q
          ? { name: { contains: opts.q, mode: 'insensitive' as const } }
          : {}),
        ...(opts.sportId ? { sportId: opts.sportId } : {}),
        ...(opts.communityId ? { communityId: opts.communityId } : {}),
        OR: [
          { communityId: null },
          { community: { visibility: 'public' } },
          ...(myCommunityIds.length
            ? [{ communityId: { in: myCommunityIds } }]
            : []),
        ],
        // "Link only" competitions are discoverable by their organizer alone.
        AND: [
          {
            OR: [
              { listed: true },
              ...(viewerUserId ? [{ createdByUserId: viewerUserId }] : []),
            ],
          },
        ],
      },
      select: {
        id: true,
        name: true,
        sportId: true,
        formatType: true,
        communityId: true,
        community: { select: { name: true } },
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  /**
   * Visibility gate for the public `GET /competitions/:id` route (Stage
   * 9-blocker fix — this endpoint previously had zero check, so any
   * caller, including unauthenticated ones, could read any competition
   * regardless of its parent community's privacy). A competition with no
   * community, or one belonging to a public community, is readable by
   * anyone — same precedent as the charter/card render routes. A private
   * community's competitions require the organizer or an active member.
   * Internal call sites (e.g. `create()`'s own return value, right after
   * the caller just made the thing) go through `getById` directly and
   * skip this gate — the creator's own immediate response never needs it.
   */
  async assertViewable(id: string, viewerUserId: string | null) {
    const gate = await this.prisma.competition.findUnique({
      where: { id },
      select: {
        createdByUserId: true,
        communityId: true,
        community: { select: { visibility: true } },
      },
    });
    if (!gate) throw new NotFoundException('Competition not found');
    if (gate.community?.visibility !== 'private') return;
    if (viewerUserId === gate.createdByUserId) return;
    if (viewerUserId) {
      const membership = await this.prisma.membership.findFirst({
        where: {
          communityId: gate.communityId!,
          userId: viewerUserId,
          status: 'active',
        },
      });
      if (membership) return;
    }
    throw new ForbiddenException(
      'This competition belongs to a private community',
    );
  }

  /**
   * Phase 3 (dedicated Match page) — resolves one `matchResult` Activity
   * (Fixture-backed OR an ad-hoc Friendly Match, same distinction
   * `ActivityService.buildCardData` already makes) into render-ready card
   * data, gated by privacy. Lives here rather than on `ActivityService`
   * (which is `@Global()` and already injected *into* this service) so it
   * can reuse `assertViewable`/`ProfileVisibilityService` directly without
   * creating a reverse module-dependency cycle.
   *
   * Deliberately stricter than `redactFixtureResultsForPrivacy` (used by
   * `getById` for a competition's full fixture LIST, which nulls just the
   * `result` field per blocked fixture so the list itself stays intact):
   * this is a single dedicated page for ONE match, so a blocked viewer
   * gets the whole page's own private/inaccessible state (a thrown
   * `ForbiddenException`), never a partially-redacted card — PRD §8's
   * "do not expose private data... never bypass authorization."
   */
  async getMatchDetail(
    activityId: string,
    viewerUserId: string | null,
  ): Promise<ActivityCardData> {
    const card = await this.activity.getCardDataForViewer(
      activityId,
      viewerUserId,
    );
    if (card.type !== 'matchResult') {
      throw new NotFoundException('Match not found');
    }

    if (card.matchRefType === 'fixture') {
      const fixture = await this.prisma.fixture.findUnique({
        where: { id: card.matchRef },
        select: {
          stage: { select: { competitionId: true } },
          entryA: { select: { memberUserIds: true } },
          entryB: { select: { memberUserIds: true } },
        },
      });
      if (!fixture) throw new NotFoundException('Match not found');
      const competitionId = fixture.stage.competitionId;
      await this.assertViewable(competitionId, viewerUserId);

      const memberIds = [
        ...((fixture.entryA?.memberUserIds as string[] | undefined) ?? []),
        ...((fixture.entryB?.memberUserIds as string[] | undefined) ?? []),
      ];
      await this.assertParticipantsViewable(
        memberIds,
        viewerUserId,
        competitionId,
      );
      return card;
    }

    // Ad-hoc Friendly Match — no Competition/community at all.
    // `winner.userId`/`loser.userId` are always set for this path (see
    // ActivityCardParticipant's own doc comment — resolveUserParticipant
    // always populates it, unlike a pair/team Entry's resolveParticipant).
    const memberIds = [card.winner?.userId, card.loser?.userId].filter(
      (v): v is string => Boolean(v),
    );
    await this.assertParticipantsViewable(memberIds, viewerUserId, null);
    return card;
  }

  /** Throws if `viewerUserId` can't see ANY private participant's result
   *  among `memberIds` — see `ProfileVisibilityService.canViewParticipantResult`. */
  private async assertParticipantsViewable(
    memberIds: string[],
    viewerUserId: string | null,
    competitionId: string | null,
  ) {
    if (!memberIds.length) return;
    const users = await this.prisma.user.findMany({
      where: { id: { in: memberIds } },
      select: { id: true, profileVisibility: true },
    });
    const privateIds = users
      .filter((u) => u.profileVisibility === 'private')
      .map((u) => u.id);
    for (const uid of privateIds) {
      const allowed = await this.profileVisibility.canViewParticipantResult(
        viewerUserId,
        uid,
        competitionId,
      );
      if (!allowed) {
        throw new ForbiddenException('This match is private');
      }
    }
  }
}
