import { Injectable } from '@nestjs/common';
import { ActivityType, Prisma, Visibility } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface CreateActivityInput {
  type: ActivityType;
  payload: Record<string, unknown>;
  competitionId?: string;
  communityId?: string;
  visibility?: Visibility;
}

function randomEventCode(): string {
  return Array.from({ length: 4 }, () => Math.random().toString(36)[2] ?? '0')
    .join('')
    .toUpperCase();
}

/**
 * Telegram doc §1/§6: ONE canonical Activity record is the source of truth
 * for the mobile feed, the notification pipeline, and Telegram fan-out —
 * never implement posting logic three times. This service only creates
 * the record; the mobile feed already reads Activities directly (no
 * separate renderer needed here), NotificationsService fans out from it,
 * and Stage 8 adds the Telegram renderer on top of the same record.
 */
@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateActivityInput) {
    // communityRef is set directly, or inherited from competitionRef's
    // parent community (Telegram doc §1) — drives ALL group routing.
    let communityId = input.communityId;
    if (!communityId && input.competitionId) {
      const competition = await this.prisma.competition.findUnique({
        where: { id: input.competitionId },
        select: { communityId: true },
      });
      communityId = competition?.communityId ?? undefined;
    }

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        return await this.prisma.activity.create({
          data: {
            id: `EVT-${randomEventCode()}`,
            type: input.type,
            payload: input.payload as unknown as Prisma.InputJsonValue,
            competitionId: input.competitionId,
            communityId,
            visibility: input.visibility ?? 'public',
          },
        });
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002' &&
          attempt < 4
        )
          continue;
        throw err;
      }
    }
    throw new Error('Failed to generate a unique Activity id after 5 attempts');
  }

  /**
   * Telegram doc §7: an Activity with a communityRef (direct or inherited)
   * is eligible for group fan-out IF that community has Telegram enabled;
   * one with no communityRef never is. Enforced as a real, callable filter
   * now even though nothing consumes it yet — Stage 8's card/caption
   * renderer calls this before posting anything.
   */
  async isEligibleForTelegramFanout(activityId: string): Promise<boolean> {
    const activity = await this.prisma.activity.findUnique({
      where: { id: activityId },
      include: { community: true },
    });
    if (!activity?.communityId || !activity.community) return false;
    return Boolean(activity.community.telegramGroupId);
  }
}
