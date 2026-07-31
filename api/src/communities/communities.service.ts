import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TelegramVerifier } from './telegram-verifier';
import { CreateCommunityDto } from './dto/create-community.dto';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';

/**
 * Community + Membership — Telegram doc §2. "Community" is the general
 * architectural term; "Club" stays the label everyone sees (no rename of
 * existing screens/roles — club_manager IS the community manager, modeled
 * here as MembershipRole.manager).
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

  async create(userId: string, dto: CreateCommunityDto) {
    return this.prisma.community.create({
      data: {
        name: dto.name,
        sports: dto.sports,
        visibility: dto.visibility ?? 'public',
        joinPolicy: dto.joinPolicy ?? 'open',
        telegramGroupId: dto.telegramGroupId,
        telegramGroupLanguage: dto.telegramGroupLanguage,
        memberships: { create: { userId, role: 'manager', status: 'active' } },
      },
      include: { memberships: true },
    });
  }

  async getById(id: string) {
    const community = await this.prisma.community.findUnique({ where: { id } });
    if (!community) throw new NotFoundException('Community not found');
    return community;
  }

  async listMembers(
    communityId: string,
    status: 'requested' | 'active' | 'left' | 'removed' = 'active',
  ) {
    await this.getById(communityId);
    return this.prisma.membership.findMany({
      where: { communityId, status },
      include: { user: true },
    });
  }

  /**
   * Public (not private) since B9 (Roadmap V2) — the same "active manager
   * of this community" gate is now also needed by `api/src/posts/`
   * (Announcement/Event/Poll creation), not just this service's own
   * membership-management actions. One check, reused, not duplicated.
   */
  async assertManager(communityId: string, userId: string) {
    const membership = await this.prisma.membership.findUnique({
      where: { communityId_userId: { communityId, userId } },
    });
    if (
      !membership ||
      membership.status !== 'active' ||
      membership.role !== 'manager'
    ) {
      throw new ForbiddenException(
        'Only an active manager of this community can do that',
      );
    }
  }

  /**
   * B9 (Roadmap V2) — News is the one feed-content type with no natural
   * community to scope it to (it's platform-wide by product decision, see
   * ROADMAP-V2.md's B9 entry). There's no platform-admin role anywhere in
   * this schema, so the chosen gate is "an active manager of ANY
   * community" — broader than `assertManager`, which needs one specific
   * `communityId` to check against.
   */
  async assertAnyManager(userId: string) {
    const membership = await this.prisma.membership.findFirst({
      where: { userId, status: 'active', role: 'manager' },
    });
    if (!membership) {
      throw new ForbiddenException(
        'Only an active manager of at least one community can do that',
      );
    }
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
    await this.assertManager(communityId, managerUserId);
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
    await this.assertManager(communityId, managerUserId);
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
    await this.assertManager(communityId, managerUserId);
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
    await this.assertManager(communityId, managerUserId);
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
