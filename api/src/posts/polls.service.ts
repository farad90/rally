import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CommunitiesService } from '../communities/communities.service';
import { ActivityService } from '../activity/activity.service';
import { TelegramCardPosterService } from '../notifications/telegram-card-poster';

export interface CreatePollInput {
  question: string;
  options: string[];
  endsAtHours?: number;
}

@Injectable()
export class PollsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly communities: CommunitiesService,
    private readonly activity: ActivityService,
    private readonly cardPoster: TelegramCardPosterService,
  ) {}

  async create(communityId: string, userId: string, input: CreatePollInput) {
    await this.communities.assertPermission(
      communityId,
      userId,
      'manage_polls',
    );
    const poll = await this.prisma.poll.create({
      data: {
        communityId,
        createdByUserId: userId,
        question: input.question,
        options: input.options,
        endsAt: input.endsAtHours
          ? new Date(Date.now() + input.endsAtHours * 3_600_000)
          : undefined,
      },
    });
    const created = await this.activity.create({
      type: 'poll',
      payload: { pollId: poll.id },
      communityId,
    });
    await this.prisma.poll.update({
      where: { id: poll.id },
      data: { activityId: created.id },
    });
    await this.cardPoster.enqueueIfEligible(created.id);
    return poll;
  }

  /**
   * No vote-changing in v1 (documented scope boundary, see ROADMAP-V2.md's
   * B9 entry) — once voted, always voted, enforced by the unique
   * `(pollId, userId)` constraint rejecting a second row outright.
   */
  async vote(pollId: string, userId: string, optionIndex: number) {
    const poll = await this.prisma.poll.findUnique({ where: { id: pollId } });
    if (!poll) throw new NotFoundException('Poll not found');

    const membership = await this.prisma.membership.findUnique({
      where: {
        communityId_userId: { communityId: poll.communityId, userId },
      },
    });
    if (!membership || membership.status !== 'active') {
      throw new ForbiddenException(
        "Only an active member of this poll's community can vote",
      );
    }

    const options = poll.options as string[];
    if (optionIndex < 0 || optionIndex >= options.length) {
      throw new BadRequestException('Invalid option index');
    }

    const existing = await this.prisma.pollVote.findUnique({
      where: { pollId_userId: { pollId, userId } },
    });
    if (existing) {
      throw new BadRequestException('You have already voted in this poll');
    }

    return this.prisma.pollVote.create({
      data: { pollId, userId, optionIndex },
    });
  }
}
