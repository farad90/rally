import { Injectable } from '@nestjs/common';
import { ChallengeStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ALL_COMMUNITY_PERMISSIONS } from '../communities/communities.service';
import { ActivityService } from '../activity/activity.service';

/**
 * Stage 7.5 addition — see WIRING-PROGRESS.md. The Stage 7 backend shipped
 * with no list/search endpoints at all (only create-and-fetch-by-id for
 * Competition, nothing for "mine"). The mobile app's Competitions tab
 * (Needs-you/Playing/Organizing) and Alerts have no way to discover what
 * belongs to the caller without one. These two read-only aggregates are
 * deliberately minimal — not a search engine, just enough to make those
 * screens real — per the scope agreed before implementing.
 *
 * `Entry.memberUserIds` is a JSON string array (not a relation table), so
 * "competitions/challenges where I have an Entry" can't be expressed as a
 * single indexed `WHERE` clause. Every other read of this field in the
 * codebase (challenges.service.ts, results.service.ts, ...) already
 * resolves it by fetching rows and checking `.includes()` in application
 * code rather than a Prisma JSON `array_contains` filter — matched here
 * for consistency, not because array_contains doesn't exist. Fine at this
 * stage's data volumes; a real "my entries" index/relation would be the
 * right fix if this ever needs to scale, not something to solve here.
 */
@Injectable()
export class MeAggregatesService {
  constructor(
    private readonly prisma: PrismaService,
    // ActivityModule is @Global() — injectable without an explicit import
    // here, same precedent every other cross-module @Global() consumer in
    // this codebase already relies on (see CLAUDE.md's Activity Engine
    // notes).
    private readonly activity: ActivityService,
  ) {}

  async getMyCompetitions(userId: string) {
    const stageSelect = {
      select: { id: true, type: true, order: true },
      orderBy: { order: 'asc' as const },
    };

    const [organizing, allEntries] = await Promise.all([
      this.prisma.competition.findMany({
        where: { createdByUserId: userId },
        include: { stages: stageSelect },
      }),
      this.prisma.entry.findMany({
        select: {
          memberUserIds: true,
          stage: { select: { competitionId: true } },
        },
      }),
    ]);

    const playedCompetitionIds = new Set(
      allEntries
        .filter((e) => (e.memberUserIds as string[]).includes(userId))
        .map((e) => e.stage.competitionId),
    );

    const organizingIds = new Set(organizing.map((c) => c.id));
    const playedOnlyIds = [...playedCompetitionIds].filter(
      (id) => !organizingIds.has(id),
    );

    const playedOnly = playedOnlyIds.length
      ? await this.prisma.competition.findMany({
          where: { id: { in: playedOnlyIds } },
          include: { stages: stageSelect },
        })
      : [];

    const toSummary = (
      c: (typeof organizing)[number],
      role: 'organizer' | 'player' | 'both',
    ) => ({
      id: c.id,
      name: c.name,
      sportId: c.sportId,
      formatType: c.formatType,
      communityId: c.communityId,
      role,
      stages: c.stages,
    });

    return [
      ...organizing.map((c) =>
        toSummary(
          c,
          playedCompetitionIds.has(c.id)
            ? ('both' as const)
            : ('organizer' as const),
        ),
      ),
      ...playedOnly.map((c) => toSummary(c, 'player' as const)),
    ];
  }

  /**
   * Communities where `userId` holds an active Founder or Admin
   * Membership — Stage 8.7's creation-flow role gate, extended by Phase 2
   * (Community Founder/Admin permissions) to also report exactly what the
   * caller can do in each one (`myRole`/`myPermissions`), not just that
   * they manage *something*. This is what lets the frontend's `+` menu
   * show "Create an Event" only for someone who actually holds
   * `manage_events` somewhere, instead of the old blanket "is a manager
   * of anything" gate. A Founder's permission list is always the full
   * `ALL_COMMUNITY_PERMISSIONS` set (their authority is implicit, never
   * stored on the row itself — see CommunitiesService.hasPermission).
   */
  async getMyManagedCommunities(userId: string) {
    const memberships = await this.prisma.membership.findMany({
      where: { userId, status: 'active', role: { in: ['founder', 'admin'] } },
      include: { community: true },
    });
    return memberships.map((m) => ({
      ...m.community,
      myRole: m.role as 'founder' | 'admin',
      myPermissions:
        m.role === 'founder' ? ALL_COMMUNITY_PERMISSIONS : m.adminPermissions,
    }));
  }

  /**
   * Rally UX/Product PRD Phase 4 — every community `userId` actively
   * belongs to, ANY role (member/admin/founder) — deliberately NOT the
   * same query as `getMyManagedCommunities` above (Founder/Admin-only).
   * Profile-facing (works for any user, tier-gated by the caller — see
   * ProfilesController), not caller-only.
   */
  async listMyCommunities(userId: string) {
    const memberships = await this.prisma.membership.findMany({
      where: { userId, status: 'active' },
      include: { community: true },
    });
    return memberships.map((m) => ({
      communityId: m.community.id,
      name: m.community.name,
      role: m.role,
    }));
  }

  async getMyChallenges(userId: string, status?: ChallengeStatus) {
    const entries = await this.prisma.entry.findMany({
      select: { id: true, memberUserIds: true },
    });
    const myEntryIds = entries
      .filter((e) => (e.memberUserIds as string[]).includes(userId))
      .map((e) => e.id);
    if (myEntryIds.length === 0) return [];

    const challenges = await this.prisma.challenge.findMany({
      where: {
        OR: [
          { challengerEntryId: { in: myEntryIds } },
          { challengedEntryId: { in: myEntryIds } },
        ],
        ...(status ? { status } : {}),
      },
      include: {
        stage: {
          select: {
            competitionId: true,
            competition: { select: { name: true } },
          },
        },
        challengerEntry: { select: { id: true, name: true } },
        challengedEntry: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const myEntryIdSet = new Set(myEntryIds);
    return challenges.map((c) => {
      const iAmChallenger = myEntryIdSet.has(c.challengerEntryId);
      const myEntry = iAmChallenger ? c.challengerEntry : c.challengedEntry;
      const opponentEntry = iAmChallenger
        ? c.challengedEntry
        : c.challengerEntry;
      return {
        id: c.id,
        stageId: c.stageId,
        competitionId: c.stage.competitionId,
        competitionName: c.stage.competition.name,
        status: c.status,
        createdAt: c.createdAt,
        respondBy: c.respondBy,
        direction: iAmChallenger
          ? ('outgoing' as const)
          : ('incoming' as const),
        myEntryId: myEntry.id,
        opponentEntryId: opponentEntry.id,
        opponentName: opponentEntry.name,
      };
    });
  }

  /**
   * Roadmap V2 follow-up — replaces src/components/profile.tsx's hardcoded
   * `STATS`/`ACHIEVEMENTS` constants (never wired to real data despite the
   * Activity Engine having shipped long ago) with real aggregates computed
   * from Fixture/Result/StandingEntry. `matches` only counts fixtures with
   * a decided result (a winnerEntryId) — an unresolved/no-show fixture
   * isn't a "played" match. `rank` is the caller's best (lowest) current
   * StandingEntry.rank across every stage they have an Entry in — there is
   * no single global rank, only per-stage standings.
   *
   * Achievement criteria are deliberately simple, real signals rather than
   * a full achievements engine (no Achievement model/history exists in the
   * schema): each is a boolean computed fresh from the same fixture/result
   * data above, not a persisted "unlocked" flag.
   */
  async getMyStats(userId: string) {
    const entries = await this.prisma.entry.findMany({
      select: { id: true, memberUserIds: true },
    });
    const myEntryIds = entries
      .filter((e) => (e.memberUserIds as string[]).includes(userId))
      .map((e) => e.id);

    if (myEntryIds.length === 0) {
      return {
        matches: 0,
        wins: 0,
        losses: 0,
        rank: null as number | null,
        achievements: {
          streak: false,
          champion: false,
          century: false,
          earlyBird: false,
          social: false,
          fairplay: false,
        },
      };
    }
    const myEntryIdSet = new Set(myEntryIds);

    const fixtures = await this.prisma.fixture.findMany({
      where: {
        OR: [
          { entryAId: { in: myEntryIds } },
          { entryBId: { in: myEntryIds } },
        ],
      },
      include: { result: true },
      orderBy: { createdAt: 'asc' },
    });
    const played = fixtures.filter((f) => f.result?.winnerEntryId);
    const wins = played.filter((f) =>
      myEntryIdSet.has(f.result!.winnerEntryId!),
    ).length;
    const losses = played.length - wins;

    let streak = 0;
    for (let i = played.length - 1; i >= 0; i--) {
      if (myEntryIdSet.has(played[i].result!.winnerEntryId!)) streak++;
      else break;
    }

    const everDisputed = played.some((f) => f.result!.disputedAt != null);

    const opponentEntryIds = new Set<string>();
    for (const f of played) {
      if (f.entryAId && !myEntryIdSet.has(f.entryAId))
        opponentEntryIds.add(f.entryAId);
      if (f.entryBId && !myEntryIdSet.has(f.entryBId))
        opponentEntryIds.add(f.entryBId);
    }

    const earlyBird = played.some(
      (f) => f.scheduledAt && f.scheduledAt.getHours() < 8,
    );

    const standings = await this.prisma.standingEntry.findMany({
      where: { entryId: { in: myEntryIds } },
      select: { rank: true, stage: { select: { type: true } } },
    });
    const rank =
      standings.length === 0 ? null : Math.min(...standings.map((s) => s.rank));
    const champion = standings.some(
      (s) => s.rank === 1 && s.stage.type === 'ladder',
    );

    return {
      matches: played.length,
      wins,
      losses,
      rank,
      achievements: {
        streak: streak >= 5,
        champion,
        century: played.length >= 100,
        earlyBird,
        social: opponentEntryIds.size >= 5,
        fairplay: played.length >= 5 && !everDisputed,
      },
    };
  }

  /**
   * Rally UX/Product PRD Phase 4 — a real, tappable Match History
   * (replacing the static StatGrid). Covers both Fixture-backed results
   * (resolved to a specific Entry, per getMyStats's own fetch-then-filter
   * shape) AND ad-hoc Friendly Match `matchResult` Activities, which have
   * no Entry/Fixture at all — a real gap getMyStats itself has always had
   * and still has (out of this method's own scope; counting is a separate,
   * pre-existing concern from listing).
   *
   * Each Fixture's own matchResult Activity id is resolved by matching
   * `payload.fixtureId` against the caller's known fixture-id set IN
   * APPLICATION CODE, not a Prisma JSON-path filter — the same convention
   * this file's own header comment and activity.service.ts's `isMine`
   * already establish for exactly this class of lookup (`Entry
   * .memberUserIds` is JSON, not a relation/indexed column). Fetching every
   * non-deleted matchResult Activity to filter in memory is a real,
   * accepted cost at this stage's data volumes — same "fine for now, a real
   * index/relation is the right fix if this ever needs to scale" precedent
   * this file already documents for its other aggregates.
   */
  async listMatches(
    userId: string,
    opts: { before?: Date; limit: number },
  ): Promise<{
    items: Awaited<ReturnType<ActivityService['getCardDataForViewer']>>[];
    nextBefore: string | null;
  }> {
    const entries = await this.prisma.entry.findMany({
      select: { id: true, memberUserIds: true },
    });
    const myEntryIds = new Set(
      entries
        .filter((e) => (e.memberUserIds as string[]).includes(userId))
        .map((e) => e.id),
    );

    const myFixtures = myEntryIds.size
      ? await this.prisma.fixture.findMany({
          where: {
            OR: [
              { entryAId: { in: [...myEntryIds] } },
              { entryBId: { in: [...myEntryIds] } },
            ],
            result: { isNot: null },
          },
          select: { id: true },
        })
      : [];
    const myFixtureIds = new Set(myFixtures.map((f) => f.id));

    const activities = await this.prisma.activity.findMany({
      where: { type: 'matchResult', deletedAt: null },
      select: { id: true, payload: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    const mine = activities.filter((a) => {
      const payload = a.payload as Record<string, unknown>;
      if (typeof payload.fixtureId === 'string') {
        return myFixtureIds.has(payload.fixtureId);
      }
      return payload.winnerUserId === userId || payload.loserUserId === userId;
    });

    const filtered = opts.before
      ? mine.filter((a) => a.createdAt < opts.before!)
      : mine;
    const page = filtered.slice(0, opts.limit);
    const nextBefore =
      filtered.length > opts.limit
        ? page[page.length - 1].createdAt.toISOString()
        : null;

    const items = await Promise.all(
      page.map((a) => this.activity.getCardDataForViewer(a.id, userId)),
    );
    return { items, nextBefore };
  }

  /**
   * Rally UX/Product PRD Phase 4 — Active Ladders + Active Competitions
   * profile sections, bucketed client-side by `stageType === 'ladder'` vs
   * everything else. Deliberately a NEW method, not a filter added to
   * getMyCompetitions (above) — that one is caller-only, has no status
   * filter (includes withdrawn/waitlisted entries), and backs the
   * Competitions tab's own broader history view; this one is
   * `Entry.status: 'active'`-only (the real "currently active" signal,
   * CLAUDE.md's own registration model) and viewer-facing (works for any
   * profile, not just the caller's own).
   *
   * Round naming is a documented simplification: a precise "Quarterfinal"
   * label needs a fully-loaded bracket's own fixtures to derive
   * (bracketRoundLabel, currently inline-only in
   * app/competition/[id].tsx) — disproportionate to re-derive here for one
   * subtitle line. Non-ladder entries get the stage's own type instead
   * (translated client-side); ladder entries get a real rank via
   * StandingEntry.
   */
  async getActiveCompetitions(userId: string) {
    const entries = await this.prisma.entry.findMany({
      where: { status: 'active' },
      select: {
        id: true,
        memberUserIds: true,
        stage: {
          select: {
            type: true,
            competition: {
              select: { id: true, name: true, sportId: true },
            },
          },
        },
      },
    });
    const mine = entries.filter((e) =>
      (e.memberUserIds as string[]).includes(userId),
    );
    if (mine.length === 0) return [];

    const ladderEntryIds = mine
      .filter((e) => e.stage.type === 'ladder')
      .map((e) => e.id);
    const standings = ladderEntryIds.length
      ? await this.prisma.standingEntry.findMany({
          where: { entryId: { in: ladderEntryIds } },
          select: { entryId: true, rank: true },
        })
      : [];
    const rankByEntryId = new Map(standings.map((s) => [s.entryId, s.rank]));

    return mine.map((e) => ({
      entryId: e.id,
      competitionId: e.stage.competition.id,
      competitionName: e.stage.competition.name,
      sportId: e.stage.competition.sportId,
      stageType: e.stage.type,
      rank:
        e.stage.type === 'ladder' ? (rankByEntryId.get(e.id) ?? null) : null,
    }));
  }
}
