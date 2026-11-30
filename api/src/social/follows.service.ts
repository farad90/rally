import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FolloweeType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Follow — v2.3 §1.2, asymmetric (two independent one-directional edges,
 * not a shared record like Relationship). Public profile or any community
 * page -> instant active; private profile -> pending until the owner
 * confirms, exactly like Instagram.
 */
@Injectable()
export class FollowsService {
  constructor(private readonly prisma: PrismaService) {}

  async follow(
    followerId: string,
    followeeType: FolloweeType,
    followeeId: string,
  ) {
    if (followeeType === 'user') {
      if (followerId === followeeId)
        throw new BadRequestException('Cannot follow yourself');
      const target = await this.prisma.user.findUnique({
        where: { id: followeeId },
      });
      if (!target) throw new NotFoundException('User not found');

      const existing = await this.prisma.follow.findFirst({
        where: { followerId, followeeType: 'user', followeeUserId: followeeId },
      });
      if (existing)
        throw new ConflictException(
          `Already ${existing.status === 'active' ? 'following' : 'requested to follow'}`,
        );

      const status =
        target.profileVisibility === 'public' ? 'active' : 'pending';
      return this.prisma.follow.create({
        data: {
          followerId,
          followeeType: 'user',
          followeeUserId: followeeId,
          status,
        },
      });
    }

    const community = await this.prisma.community.findUnique({
      where: { id: followeeId },
    });
    if (!community) throw new NotFoundException('Community not found');

    const existing = await this.prisma.follow.findFirst({
      where: {
        followerId,
        followeeType: 'community',
        followeeCommunityId: followeeId,
      },
    });
    if (existing)
      throw new ConflictException('Already following this community');

    // v2.3 §1.2: any community page -> instant active, regardless of the
    // community's own public/private visibility flag.
    return this.prisma.follow.create({
      data: {
        followerId,
        followeeType: 'community',
        followeeCommunityId: followeeId,
        status: 'active',
      },
    });
  }

  async accept(id: string, userId: string) {
    const follow = await this.getOrThrow(id);
    if (follow.followeeType !== 'user' || follow.followeeUserId !== userId) {
      throw new ForbiddenException(
        'Only the target of this follow request can accept it',
      );
    }
    if (follow.status !== 'pending')
      throw new BadRequestException(`Follow is ${follow.status}, not pending`);
    return this.prisma.follow.update({
      where: { id },
      data: { status: 'active' },
    });
  }

  async decline(id: string, userId: string) {
    const follow = await this.getOrThrow(id);
    if (follow.followeeType !== 'user' || follow.followeeUserId !== userId) {
      throw new ForbiddenException(
        'Only the target of this follow request can decline it',
      );
    }
    await this.prisma.follow.delete({ where: { id } });
    return { ok: true };
  }

  async unfollow(id: string, followerId: string) {
    const follow = await this.getOrThrow(id);
    if (follow.followerId !== followerId)
      throw new ForbiddenException('Only the follower can unfollow');
    await this.prisma.follow.delete({ where: { id } });
    return { ok: true };
  }

  async listFollowers(followeeType: FolloweeType, followeeId: string) {
    return this.prisma.follow.findMany({
      where:
        followeeType === 'user'
          ? {
              followeeType: 'user',
              followeeUserId: followeeId,
              status: 'active',
            }
          : {
              followeeType: 'community',
              followeeCommunityId: followeeId,
              status: 'active',
            },
      include: { follower: true },
    });
  }

  // Rally UX/Product PRD Phase 4 — `followeeUser`/`followeeCommunity`
  // included so the new Following screen can render names/avatars without
  // a second round trip; purely additive on the wire, existing consumers
  // (the Follow-button check, TourProvider's migration-signal check) only
  // ever read `followeeUserId`/`migratedFromRelationshipId`, unaffected.
  async listFollowing(followerId: string) {
    return this.prisma.follow.findMany({
      where: { followerId, status: 'active' },
      include: { followeeUser: true, followeeCommunity: true },
    });
  }

  /** Requests awaiting the caller's approval (private profiles). Only public
   *  identity fields of each requester are selected. */
  async listPendingRequests(userId: string) {
    return this.prisma.follow.findMany({
      where: {
        followeeType: 'user',
        followeeUserId: userId,
        status: 'pending',
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        createdAt: true,
        follower: {
          select: {
            id: true,
            name: true,
            username: true,
            initials: true,
            tone: true,
            avatarUrl: true,
          },
        },
      },
    });
  }

  private async getOrThrow(id: string) {
    const follow = await this.prisma.follow.findUnique({ where: { id } });
    if (!follow) throw new NotFoundException('Follow not found');
    return follow;
  }
}
