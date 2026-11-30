import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CommunityPermission, Membership, RoleType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PUBLIC_USER_SELECT } from '../common/public-user';
import { TelegramVerifier } from './telegram-verifier';
import { CreateCommunityDto } from './dto/create-community.dto';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';

// Rally UX/Product PRD §6 — a Founder's authority is implicit, never
// stored redundantly as "all 7 permissions" on their own Membership row.
// Exported so `me-aggregates.service.ts`'s `getMyManagedCommunities` can
// report a Founder's effective permission set to the frontend without
// duplicating this list.
export const ALL_COMMUNITY_PERMISSIONS: CommunityPermission[] =
  Object.values(CommunityPermission);

/**
 * Community + Membership — Telegram doc §2. "Community" is the general
 * architectural term; "Club" stays the label everyone sees (no rename of
 * existing screens/roles). Rally UX/Product PRD §6 (Phase 2) — Founder
 * (exactly one, ultimate control) and Admin (granular, Founder-assigned
 * `CommunityPermission`s) replace the old flat `MembershipRole.manager` —
 * see `hasPermission`/`assertFounder`/`assertPermission` below.
 */
@Injectable()
export class CommunitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly telegramVerifier: TelegramVerifier,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Stage 7.5 addition — see WIRING-PROGRESS.md deliverable 5a. The
   * backend shipped Stage 7 with no list/search endpoint for communities
   * at all (only create-and-fetch-by-id); Explore's Clubs section and a
   * "find a community to join" flow have nothing to call without one.
   * Deliberately minimal: public communities only (a private community's
   * existence isn't meant to be casually discoverable), name substring
   * match, capped result count — not a general search engine. `sports` is
   * a Json string array, filtered in application code after fetch for the
   * same reason every other Json-array read in this codebase does that
   * (see api/src/users/me-aggregates.service.ts's header comment) rather
   * than a Prisma `array_contains` filter.
   */
  async list(search?: string, sportId?: string) {
    const communities = await this.prisma.community.findMany({
      where: {
        visibility: 'public',
        ...(search
          ? { name: { contains: search, mode: 'insensitive' as const } }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    if (!sportId) return communities;
    return communities.filter((c) => (c.sports as string[]).includes(sportId));
  }

  private async emitMembershipJoined(communityId: string, userId: string) {
    await this.activity.create({
      type: 'membershipJoined',
      payload: { userId },
      communityId,
    });
  }

  /**
   * PRD §6 — "An Organizer can own exactly ONE Community." Enforced here
   * (the only path that can ever create a new Founder-hood), prospectively
   * only — existing data from before this rule existed is grandfathered,
   * not retroactively broken (matches this repo's own established
   * precedent for this exact class of newly-introduced constraint, e.g.
   * Phase 5's Follow-Only migration). No dedicated Organizer-activation
   * flow exists yet (only Coach has one, `CoachService.activate`) — so
   * founding a Community is what makes someone a real, derived Organizer,
   * granted here via the identical `role.upsert` shape `activate()` uses.
   */
  async create(userId: string, dto: CreateCommunityDto) {
    const existingFounder = await this.prisma.membership.findFirst({
      where: { userId, role: 'founder', status: 'active' },
    });
    if (existingFounder) {
      throw new ConflictException('An Organizer can only found one Community');
    }

    const community = await this.prisma.community.create({
      data: {
        name: dto.name,
        sports: dto.sports,
        visibility: dto.visibility ?? 'public',
        joinPolicy: dto.joinPolicy ?? 'open',
        telegramGroupId: dto.telegramGroupId,
        telegramGroupLanguage: dto.telegramGroupLanguage,
        memberships: { create: { userId, role: 'founder', status: 'active' } },
      },
      include: { memberships: true },
    });

    await this.prisma.role.upsert({
      where: { userId_type: { userId, type: RoleType.organizer } },
      update: {},
      create: { userId, type: RoleType.organizer },
    });

    return community;
  }

  async getById(id: string) {
    const community = await this.prisma.community.findUnique({ where: { id } });
    if (!community) throw new NotFoundException('Community not found');
    return community;
  }

  /**
   * Phase 3 (dedicated Match/Event pages) — a generic "is this community's
   * content visible to this viewer" gate, extracted so any community-
   * scoped entity can reuse it rather than reimplementing the private-
   * community check inline. Mirrors `CompetitionsService.assertViewable`'s
   * own private-community branch (`competitions.service.ts`) exactly,
   * minus that method's extra "or you're the competition's creator"
   * bypass — an Event's (or Announcement's/Poll's/News's, if ever built)
   * creator already holds the relevant `manage_*` permission and is
   * therefore necessarily an active member already, so no separate
   * bypass is needed here.
   */
  async assertCommunityViewable(
    communityId: string,
    viewerUserId: string | null,
  ) {
    const community = await this.prisma.community.findUnique({
      where: { id: communityId },
      select: { visibility: true },
    });
    if (!community) throw new NotFoundException('Community not found');
    if (community.visibility !== 'private') return;
    if (viewerUserId) {
      const membership = await this.prisma.membership.findFirst({
        where: { communityId, userId: viewerUserId, status: 'active' },
      });
      if (membership) return;
    }
    throw new ForbiddenException('This content belongs to a private community');
  }

  /** A private community's member lists (every status, pending requests
   *  included) are readable by its active members only. Public communities'
   *  lists stay readable by anyone. */
  async listMembers(
    communityId: string,
    viewerUserId: string | null,
    status: 'requested' | 'active' | 'left' | 'removed' = 'active',
  ) {
    await this.assertCommunityViewable(communityId, viewerUserId);
    return this.prisma.membership.findMany({
      where: { communityId, status },
      include: { user: { select: PUBLIC_USER_SELECT } },
    });
  }

  /**
   * Pure — a Founder implicitly holds every permission; an Admin holds
   * only what's in their own `adminPermissions`; a plain Member (or no
   * membership at all) holds none. The single source of truth every
   * `assert*`/`hasPermission` method below, plus `CommentsService`'s
   * content-moderation check, defers to — never reimplemented inline.
   */
  private membershipHasPermission(
    membership: Pick<Membership, 'status' | 'role' | 'adminPermissions'> | null,
    permission: CommunityPermission,
  ): boolean {
    if (!membership || membership.status !== 'active') return false;
    if (membership.role === 'founder') return true;
    return (
      membership.role === 'admin' &&
      membership.adminPermissions.includes(permission)
    );
  }

  /** Founder-only actions — assigning/revoking Admin permissions, per PRD
   *  §6 ("The Founder has ultimate control"). No permission can substitute
   *  for this — an Admin, even with every permission granted, still can't
   *  manage other Admins. */
  async assertFounder(communityId: string, userId: string) {
    const membership = await this.prisma.membership.findUnique({
      where: { communityId_userId: { communityId, userId } },
    });
    if (
      !membership ||
      membership.status !== 'active' ||
      membership.role !== 'founder'
    ) {
      throw new ForbiddenException('Only this community’s Founder can do that');
    }
  }

  /**
   * Public (not private) since B9 (Roadmap V2) — the same community-scoped
   * gate is needed by `api/src/posts/` (Announcement/Event/Poll creation),
   * `api/src/competitions/` (competition creation), and this service's own
   * membership-management actions. Replaces the old flat `assertManager` —
   * every call site now names its own specific `CommunityPermission`
   * rather than a blanket "is a manager" check.
   */
  async assertPermission(
    communityId: string,
    userId: string,
    permission: CommunityPermission,
  ) {
    const membership = await this.prisma.membership.findUnique({
      where: { communityId_userId: { communityId, userId } },
    });
    if (!this.membershipHasPermission(membership, permission)) {
      throw new ForbiddenException(
        `You don't have the '${permission}' permission in this community`,
      );
    }
  }

  /**
   * Non-throwing counterpart to `assertPermission`, for callers that need
   * a boolean rather than an exception — `CommentsService`'s content-
   * moderation authorization (deleting someone else's comment), so it can
   * combine this with its own author/card-owner checks in one expression.
   */
  async hasPermission(
    communityId: string,
    userId: string,
    permission: CommunityPermission,
  ): Promise<boolean> {
    const membership = await this.prisma.membership.findUnique({
      where: { communityId_userId: { communityId, userId } },
    });
    return this.membershipHasPermission(membership, permission);
  }

  /**
   * B9 (Roadmap V2) — News is the one feed-content type with no natural
   * community to scope it to (it's platform-wide by product decision, see
   * ROADMAP-V2.md's B9 entry). The gate is "holds this permission in ANY
   * community" — broader than `assertPermission`, which needs one specific
   * `communityId` to check against. Replaces the old `assertAnyManager`.
   */
  async assertAnyPermission(userId: string, permission: CommunityPermission) {
    const memberships = await this.prisma.membership.findMany({
      where: { userId, status: 'active', role: { in: ['founder', 'admin'] } },
    });
    const holds = memberships.some((m) =>
      this.membershipHasPermission(m, permission),
    );
    if (!holds) {
      throw new ForbiddenException(
        `You don't have the '${permission}' permission in any community`,
      );
    }
  }

  /**
   * Founder-only. One method covers both promoting a plain Member to
   * Admin (with the given permission set) and editing an existing Admin's
   * grants — idempotent either way. Rejects targeting the Founder
   * themself (no Founder transfer/succession in this phase — not in the
   * PRD, not built) and targeting anyone who isn't an active member.
   */
  async setAdminPermissions(
    communityId: string,
    targetUserId: string,
    permissions: CommunityPermission[],
    founderUserId: string,
  ) {
    await this.assertFounder(communityId, founderUserId);
    if (targetUserId === founderUserId) {
      throw new BadRequestException(
        'The Founder’s own permissions can’t be edited this way',
      );
    }
    const target = await this.prisma.membership.findUnique({
      where: { communityId_userId: { communityId, userId: targetUserId } },
    });
    if (!target || target.status !== 'active') {
      throw new NotFoundException('Membership not found');
    }
    if (target.role === 'founder') {
      throw new BadRequestException(
        'The Founder’s own permissions can’t be edited this way',
      );
    }
    return this.prisma.membership.update({
      where: { id: target.id },
      data: { role: 'admin', adminPermissions: permissions },
    });
  }

  /** Founder-only — demotes an Admin back to a plain Member and clears
   *  their permission grants. */
  async removeAdmin(
    communityId: string,
    targetUserId: string,
    founderUserId: string,
  ) {
    await this.assertFounder(communityId, founderUserId);
    const target = await this.prisma.membership.findUnique({
      where: { communityId_userId: { communityId, userId: targetUserId } },
    });
    if (!target || target.status !== 'active' || target.role !== 'admin') {
      throw new NotFoundException('Active Admin membership not found');
    }
    return this.prisma.membership.update({
      where: { id: target.id },
      data: { role: 'member', adminPermissions: [] },
    });
  }

  /**
   * v2.1's self-service join — v2.1 §2.1: open -> instant active,
   * request-approval -> requested (manager approves), invite-only -> no
   * self-service path (a manager must add you, or use the Telegram bridge).
   */
  async join(communityId: string, userId: string) {
    const community = await this.getById(communityId);
    const existing = await this.prisma.membership.findUnique({
      where: { communityId_userId: { communityId, userId } },
    });
    if (
      existing &&
      (existing.status === 'active' || existing.status === 'requested')
    ) {
      throw new ConflictException(`Membership already ${existing.status}`);
    }

    if (community.joinPolicy === 'invite_only') {
      throw new ForbiddenException(
        'This community is invite-only — ask a manager to add you',
      );
    }

    const status = community.joinPolicy === 'open' ? 'active' : 'requested';
    const membership = existing
      ? await this.prisma.membership.update({
          where: { id: existing.id },
          data: { status, role: 'member', joinedVia: 'request' },
        })
      : await this.prisma.membership.create({
          data: {
            communityId,
            userId,
            status,
            role: 'member',
            joinedVia: 'request',
          },
        });
    if (status === 'active')
      await this.emitMembershipJoined(communityId, userId);
    return membership;
  }

  async approveMembership(
    communityId: string,
    membershipId: string,
    managerUserId: string,
  ) {
    await this.assertPermission(communityId, managerUserId, 'manage_members');
    const membership = await this.getMembershipOrThrow(
      communityId,
      membershipId,
    );
    if (membership.status !== 'requested')
      throw new BadRequestException(
        `Membership is ${membership.status}, not requested`,
      );
    const updated = await this.prisma.membership.update({
      where: { id: membershipId },
      data: { status: 'active' },
    });
    await this.emitMembershipJoined(communityId, membership.userId);
    await this.notifications.notify(
      membership.userId,
      'community',
      'notif_membership_approved',
      { communityId },
    );
    return updated;
  }

  async declineMembership(
    communityId: string,
    membershipId: string,
    managerUserId: string,
  ) {
    await this.assertPermission(communityId, managerUserId, 'manage_members');
    const membership = await this.getMembershipOrThrow(
      communityId,
      membershipId,
    );
    if (membership.status !== 'requested')
      throw new BadRequestException(
        `Membership is ${membership.status}, not requested`,
      );
    return this.prisma.membership.update({
      where: { id: membershipId },
      data: { status: 'removed' },
    });
  }

  async addMember(
    communityId: string,
    targetUserId: string,
    managerUserId: string,
  ) {
    await this.assertPermission(communityId, managerUserId, 'manage_members');
    const existing = await this.prisma.membership.findUnique({
      where: { communityId_userId: { communityId, userId: targetUserId } },
    });
    const membership = existing
      ? await this.prisma.membership.update({
          where: { id: existing.id },
          data: { status: 'active' },
        })
      : await this.prisma.membership.create({
          data: {
            communityId,
            userId: targetUserId,
            status: 'active',
            role: 'member',
          },
        });
    await this.emitMembershipJoined(communityId, targetUserId);
    return membership;
  }

  async leave(communityId: string, userId: string) {
    const membership = await this.prisma.membership.findUnique({
      where: { communityId_userId: { communityId, userId } },
    });
    if (!membership || membership.status !== 'active')
      throw new BadRequestException(
        'You are not an active member of this community',
      );
    return this.prisma.membership.update({
      where: { id: membership.id },
      data: { status: 'left' },
    });
  }

  async removeMember(
    communityId: string,
    targetUserId: string,
    managerUserId: string,
  ) {
    await this.assertPermission(communityId, managerUserId, 'manage_members');
    const membership = await this.prisma.membership.findUnique({
      where: { communityId_userId: { communityId, userId: targetUserId } },
    });
    if (!membership) throw new NotFoundException('Membership not found');
    return this.prisma.membership.update({
      where: { id: membership.id },
      data: { status: 'removed' },
    });
  }

  /**
   * Telegram doc §2.3: verified Telegram co-membership overrides the
   * community's joinPolicy ENTIRELY, including invite-only — organizer-
   * controlled group membership already is the vetting.
   */
  async verifyTelegramMember(
    communityId: string,
    userId: string,
    telegramUserId: string,
  ) {
    const community = await this.getById(communityId);
    if (!community.telegramGroupId)
      throw new BadRequestException(
        'This community has no linked Telegram group',
      );

    const verified = await this.telegramVerifier.isMemberOfGroup(
      community.telegramGroupId,
      telegramUserId,
    );
    if (!verified) return { verified: false };

    const existing = await this.prisma.membership.findUnique({
      where: { communityId_userId: { communityId, userId } },
    });
    const membership = existing
      ? await this.prisma.membership.update({
          where: { id: existing.id },
          data: { status: 'active', joinedVia: 'telegram_bridge' },
        })
      : await this.prisma.membership.create({
          data: {
            communityId,
            userId,
            status: 'active',
            role: 'member',
            joinedVia: 'telegram_bridge',
          },
        });
    await this.emitMembershipJoined(communityId, userId);

    return { verified: true, membership };
  }

  private async getMembershipOrThrow(
    communityId: string,
    membershipId: string,
  ) {
    const membership = await this.prisma.membership.findUnique({
      where: { id: membershipId },
    });
    if (!membership || membership.communityId !== communityId)
      throw new NotFoundException('Membership not found');
    return membership;
  }
}
