import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma, PlayerTraitTag } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { assertPlayedEachOther } from '../reviews/match-eligibility';
import { CreatePlayerTraitSubmissionDto } from './dto/create-player-trait-submission.dto';

// PRD: "only display a Trait once enough independent Match data exists" —
// no number specified. Stated plainly as a numeric default, not a
// product-critical call: a tag needs at least this many INDEPENDENT
// submissions (distinct raters, enforced by the unique constraint) before
// it's shown on a profile at all.
export const MIN_SUBMISSIONS_FOR_DISPLAY = 3;

export interface PlayerTraitAggregateDto {
  totalSubmissions: number;
  // Only tags at/above MIN_SUBMISSIONS_FOR_DISPLAY, sorted by frequency
  // desc. Never includes rater identity — the aggregate query below never
  // selects raterUserId, satisfying "do not show who submitted which
  // trait" by construction, not by post-filtering.
  traits: Array<{ tag: PlayerTraitTag; count: number }>;
}

/**
 * Rally UX/Product PRD Phase 4 — Player Traits, a genuinely new subsystem
 * shipping ALONGSIDE Review (§11), not replacing it. Reuses Review's own
 * "did these two users play each other in a confirmed match" eligibility
 * check (assertPlayedEachOther, extracted from ReviewsService for exactly
 * this reuse) rather than reimplementing it.
 */
@Injectable()
export class PlayerTraitsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    raterUserId: string,
    dto: CreatePlayerTraitSubmissionDto,
  ): Promise<{ id: string }> {
    if (dto.ratedUserId === raterUserId) {
      throw new BadRequestException('Cannot submit traits for yourself');
    }

    await assertPlayedEachOther(
      this.prisma,
      raterUserId,
      dto.ratedUserId,
      dto.matchRef,
      dto.matchRefType,
    );

    try {
      const created = await this.prisma.playerTraitSubmission.create({
        data: {
          raterUserId,
          ratedUserId: dto.ratedUserId,
          matchRef: dto.matchRef,
          matchRefType: dto.matchRefType,
          traits: dto.traits,
        },
      });
      return { id: created.id };
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'You have already submitted traits for this match',
        );
      }
      throw err;
    }
  }

  async getAggregate(userId: string): Promise<PlayerTraitAggregateDto> {
    const submissions = await this.prisma.playerTraitSubmission.findMany({
      where: { ratedUserId: userId },
      select: { traits: true },
    });
    const counts = new Map<PlayerTraitTag, number>();
    for (const submission of submissions) {
      for (const tag of submission.traits) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    const traits = [...counts.entries()]
      .filter(([, count]) => count >= MIN_SUBMISSIONS_FOR_DISPLAY)
      .sort((a, b) => b[1] - a[1])
      .map(([tag, count]) => ({ tag, count }));

    return { totalSubmissions: submissions.length, traits };
  }
}
