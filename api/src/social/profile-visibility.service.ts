import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type VisibilityTier = 'public' | 'follow' | 'none';

/**
 * v2.3 §1.3, single-tier as of Phase 5 (Follow-Only Social Graph — an
 * explicit product decision that supersedes v2.3's original two-tier
 * design, see CLAUDE.md's "Social Graph & Ladder Rules — v2.3" section
 * and its Phase 5 writeup). The ONE shared place this rule is enforced
 * (CLAUDE.md hard rule: not reimplemented per endpoint). Public profiles
 * show everything to everyone regardless of any relationship. Private
 * profiles: none -> basics only; active/approved Follow -> the FULL
 * payload (bio/city/achievements/recentActivity) — the same payload an
 * active Connection used to unlock before Connection was removed as a
 * feature. Connection (`Relationship{type:'connection'}`) is no longer
 * consulted here at all; historical rows still exist in the DB (see
 * schema.prisma) but this service never reads them anymore.
 */
@Injectable()
export class ProfileVisibilityService {
  constructor(private readonly prisma: PrismaService) {}

  private async computeTier(
    viewerUserId: string | null,
    targetUserId: string,
  ): Promise<VisibilityTier> {
    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!target) throw new NotFoundException('User not found');
    if (target.profileVisibility === 'public') return 'public';
    if (viewerUserId === targetUserId) return 'follow'; // viewing your own profile sees everything
    if (!viewerUserId) return 'none'; // unauthenticated viewer of a private profile

    const approvedFollow = await this.prisma.follow.findFirst({
      where: {
        followerId: viewerUserId,
        followeeType: 'user',
        followeeUserId: targetUserId,
        status: 'active',
      },
    });
    if (approvedFollow) return 'follow';

    return 'none';
  }

  /**
   * Rally UX/Product PRD Phase 4 — a public wrapper around the private
   * `computeTier`, reused by every new profile-aggregate endpoint (Match
   * History, Active Ladders/Competitions, Communities, Followers/
   * Following) so each one gates itself the exact same way
   * `getVisibleProfile` already gates bio/achievements/recentActivity —
   * one tier computation, not five reimplementations of it.
   */
  async getTier(
    viewerUserId: string | null,
    targetUserId: string,
  ): Promise<VisibilityTier> {
    return this.computeTier(viewerUserId, targetUserId);
  }

  async getVisibleProfile(viewerUserId: string | null, targetUserId: string) {
    const tier = await this.computeTier(viewerUserId, targetUserId);
    const target = await this.prisma.user.findUniqueOrThrow({
      where: { id: targetUserId },
      include: {
        playerProfile: true,
        memberships: {
          where: { status: 'active' },
          include: { community: true },
        },
      },
    });

    const basics = {
      id: target.id,
      name: target.name,
      username: target.username,
      initials: target.initials,
      tone: target.tone,
      avatarUrl: target.avatarUrl,
      avatarSource: target.avatarSource,
      sports: target.sports,
      communities: target.memberships.map((m) => ({
        id: m.community.id,
        name: m.community.name,
      })),
    };

    if (tier === 'none') return { tier, ...basics };

    // 'public' or 'follow' — both now get the full payload.
    return {
      tier,
      ...basics,
      recentActivity: [] as unknown[], // Phase 5's Activity Engine populates this
      bio: target.bio,
      city: target.city,
      achievements: target.playerProfile?.achievements ?? [],
    };
  }

  /**
   * Phase 5 item 4 — real fixture-level result-visibility gating, adapted
   * from the executive spec's `canViewFixtureResult` pseudocode to this
   * codebase's actual naming: a participant always sees their own result;
   * an active Follow of a private-profile participant unlocks it (the
   * same single-tier rule `getVisibleProfile` enforces above — a viewer
   * who can see the participant's full profile can see their results
   * too); otherwise a private-profile participant's result is visible
   * only to someone who shares an active `Membership` with them in the
   * `Community` the fixture's `Competition` belongs to (co-membership is
   * itself the vetting, same precedent as CLAUDE.md's "Privacy is
   * community-scoped" Activity Engine rule). A public-profile participant
   * is always visible — no gate needed.
   *
   * This is deliberately PER PARTICIPANT, not per fixture: a doubles/team
   * fixture can have one public and one private participant, and each is
   * gated independently. Callers combine per-participant results with AND
   * (viewer must clear the gate for every private participant on the
   * fixture) — see CompetitionsService.redactFixtureResultsForPrivacy,
   * the one real call site as of Phase 5.
   */
  /**
   * `competitionId: string | null` — Phase 3 (dedicated Match page)
   * extension: an ad-hoc/Friendly Match result has no Competition at all
   * to fall back to a shared-membership check against. `null` skips
   * straight past that branch to `false`, exactly mirroring the existing
   * "standalone competition, no shared community to fall back on" case
   * just below (a communityId-less Competition already produces the
   * identical outcome) — not a new rule, just an early exit for a second
   * real case that behaves the same way.
   */
  async canViewParticipantResult(
    viewerUserId: string | null,
    participantUserId: string,
    competitionId: string | null,
  ): Promise<boolean> {
    if (viewerUserId === participantUserId) return true;

    const target = await this.prisma.user.findUnique({
      where: { id: participantUserId },
      select: { profileVisibility: true },
    });
    if (!target) return true; // unknown/foreign user id — not this gate's concern

    if (target.profileVisibility === 'public') return true;
    if (!viewerUserId) return false;

    const approvedFollow = await this.prisma.follow.findFirst({
      where: {
        followerId: viewerUserId,
        followeeType: 'user',
        followeeUserId: participantUserId,
        status: 'active',
      },
    });
    if (approvedFollow) return true;

    if (!competitionId) return false; // no Competition at all (ad-hoc match) — no shared community to fall back on

    const competition = await this.prisma.competition.findUnique({
      where: { id: competitionId },
      select: { communityId: true },
    });
    if (!competition?.communityId) return false; // standalone competition, no shared community to fall back on

    const [viewerMembership, participantMembership] = await Promise.all([
      this.prisma.membership.findFirst({
        where: {
          communityId: competition.communityId,
          userId: viewerUserId,
          status: 'active',
        },
      }),
      this.prisma.membership.findFirst({
        where: {
          communityId: competition.communityId,
          userId: participantUserId,
          status: 'active',
        },
      }),
    ]);
    return Boolean(viewerMembership && participantMembership);
  }
}
