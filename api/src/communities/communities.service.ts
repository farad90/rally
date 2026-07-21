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
  ) {}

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

  private async assertManager(communityId: string, userId: string) {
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
    if (existing) {
      return this.prisma.membership.update({
        where: { id: existing.id },
        data: { status, role: 'member', joinedVia: 'request' },
      });
    }
    return this.prisma.membership.create({
      data: {
        communityId,
        userId,
        status,
        role: 'member',
        joinedVia: 'request',
      },
    });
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
    return this.prisma.membership.update({
      where: { id: membershipId },
      data: { status: 'active' },
    });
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
    if (existing) {
      return this.prisma.membership.update({
        where: { id: existing.id },
        data: { status: 'active' },
      });
    }
    return this.prisma.membership.create({
      data: {
        communityId,
        userId: targetUserId,
        status: 'active',
        role: 'member',
      },
    });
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
