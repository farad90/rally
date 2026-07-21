import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type VisibilityTier = 'public' | 'connection' | 'follow' | 'none';

/**
 * v2.3 §1.3 — the ONE shared place this two-tier rule is enforced
 * (CLAUDE.md hard rule: not reimplemented per endpoint). Public profiles
 * show everything to everyone regardless of either relationship. Private
 * profiles: none -> basics only; approved Follow -> + recent activity;
 * active Connection -> + full stats/history/achievements. Connection does
 * NOT require also Following — it's the stronger tier and stands alone.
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
    if (viewerUserId === targetUserId) return 'connection'; // viewing your own profile sees everything
    if (!viewerUserId) return 'none'; // unauthenticated viewer of a private profile

    const activeConnection = await this.prisma.relationship.findFirst({
      where: {
        type: 'connection',
        status: 'active',
        OR: [
          { partyAId: viewerUserId, partyBId: targetUserId },
          { partyAId: targetUserId, partyBId: viewerUserId },
        ],
      },
    });
    if (activeConnection) return 'connection';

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

    const withActivity = { ...basics, recentActivity: [] as unknown[] }; // Phase 5's Activity Engine populates this
    if (tier === 'follow') return { tier, ...withActivity };

    // 'public' or 'connection' — full tier.
    return {
      tier,
      ...withActivity,
      bio: target.bio,
      city: target.city,
      achievements: target.playerProfile?.achievements ?? [],
    };
  }
}
