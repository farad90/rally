import { Injectable } from '@nestjs/common';
import { ChallengeStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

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
  constructor(private readonly prisma: PrismaService) {}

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

  /** Communities where `userId` holds an active `manager` Membership — Stage 8.7's creation-flow role gate. */
  async getMyManagedCommunities(userId: string) {
    const memberships = await this.prisma.membership.findMany({
      where: { userId, status: 'active', role: 'manager' },
      include: { community: true },
    });
    return memberships.map((m) => m.community);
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
}
