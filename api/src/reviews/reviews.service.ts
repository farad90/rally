import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Review } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateReviewDto } from './dto/create-review.dto';

export interface ReviewDto {
  id: string;
  reviewerUserId: string;
  reviewedUserId: string;
  matchRef: string;
  matchRefType: 'fixture' | 'activity';
  sportsmanship: number;
  communication: number;
  punctuality: number;
  overall: number;
  wouldPlayAgain: boolean;
  createdAt: string;
}

export interface ReviewAggregateDto {
  reviewCount: number;
  averageSportsmanship: number | null;
  averageCommunication: number | null;
  averagePunctuality: number | null;
  averageOverall: number | null;
  wouldPlayAgainPercent: number | null;
}

/**
 * Player Connection & Game Discovery v1 §11 — Trust & Reviews, a genuinely
 * new subsystem. Eligibility ("only two users who share a CONFIRMED
 * completed match... can review each other") is enforced entirely here
 * against real Fixture/Activity participation records — never client-
 * trusted, per the doc's own explicit instruction.
 */
@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  private toDto(review: Review): ReviewDto {
    return {
      id: review.id,
      reviewerUserId: review.reviewerUserId,
      reviewedUserId: review.reviewedUserId,
      matchRef: review.matchRef,
      matchRefType: review.matchRefType,
      sportsmanship: review.sportsmanship,
      communication: review.communication,
      punctuality: review.punctuality,
      overall: review.overall,
      wouldPlayAgain: review.wouldPlayAgain,
      createdAt: review.createdAt.toISOString(),
    };
  }

  /**
   * A real, CONFIRMED Fixture-backed result — any competition format.
   * Reviewer and reviewed must have played on OPPOSITE sides (this
   * subsystem is about post-match opponent reputation, not rating your own
   * doubles/team partner).
   */
  private async assertEligibleForFixture(
    reviewerUserId: string,
    reviewedUserId: string,
    fixtureId: string,
  ): Promise<void> {
    const fixture = await this.prisma.fixture.findUnique({
      where: { id: fixtureId },
      include: { entryA: true, entryB: true, result: true },
    });
    if (!fixture) throw new NotFoundException('Match not found');
    if (!fixture.result?.confirmedByUserId) {
      throw new ForbiddenException('This match has no confirmed result yet');
    }
    const aIds = (fixture.entryA?.memberUserIds as string[] | undefined) ?? [];
    const bIds = (fixture.entryB?.memberUserIds as string[] | undefined) ?? [];
    const playedEachOther =
      (aIds.includes(reviewerUserId) && bIds.includes(reviewedUserId)) ||
      (bIds.includes(reviewerUserId) && aIds.includes(reviewedUserId));
    if (!playedEachOther) {
      throw new ForbiddenException(
        'You did not play against this user in this match',
      );
    }
  }

  /**
   * A confirmed Friendly Match matchResult Activity (§8.2) — identified by
   * carrying winnerUserId/loserUserId directly (a Fixture-backed
   * matchResult carries winnerEntryId/loserEntryId instead, see
   * ActivityService.buildCardData's own branch for the same distinction).
   */
  private async assertEligibleForActivity(
    reviewerUserId: string,
    reviewedUserId: string,
    activityId: string,
  ): Promise<void> {
    const activity = await this.prisma.activity.findUnique({
      where: { id: activityId },
    });
    if (!activity || activity.deletedAt || activity.type !== 'matchResult') {
      throw new NotFoundException('Match not found');
    }
    const payload = activity.payload as Record<string, unknown>;
    const winnerUserId = payload.winnerUserId as string | undefined;
    const loserUserId = payload.loserUserId as string | undefined;
    if (!winnerUserId || !loserUserId) {
      throw new ForbiddenException(
        'This match is not a confirmed Friendly Match result',
      );
    }
    const participants = new Set([winnerUserId, loserUserId]);
    if (
      !participants.has(reviewerUserId) ||
      !participants.has(reviewedUserId)
    ) {
      throw new ForbiddenException(
        'You did not play against this user in this match',
      );
    }
  }

  async create(
    reviewerUserId: string,
    dto: CreateReviewDto,
  ): Promise<ReviewDto> {
    if (dto.reviewedUserId === reviewerUserId) {
      throw new BadRequestException('Cannot review yourself');
    }

    if (dto.matchRefType === 'fixture') {
      await this.assertEligibleForFixture(
        reviewerUserId,
        dto.reviewedUserId,
        dto.matchRef,
      );
    } else {
      await this.assertEligibleForActivity(
        reviewerUserId,
        dto.reviewedUserId,
        dto.matchRef,
      );
    }

    try {
      const created = await this.prisma.review.create({
        data: {
          reviewerUserId,
          reviewedUserId: dto.reviewedUserId,
          matchRef: dto.matchRef,
          matchRefType: dto.matchRefType,
          sportsmanship: dto.sportsmanship,
          communication: dto.communication,
          punctuality: dto.punctuality,
          overall: dto.overall,
          wouldPlayAgain: dto.wouldPlayAgain,
        },
      });
      return this.toDto(created);
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('You have already reviewed this match');
      }
      throw err;
    }
  }

  /** §11 profile display — aggregate rating + match count + would-play-again %. */
  async getAggregate(userId: string): Promise<ReviewAggregateDto> {
    const reviews = await this.prisma.review.findMany({
      where: { reviewedUserId: userId },
    });
    const reviewCount = reviews.length;
    if (reviewCount === 0) {
      return {
        reviewCount: 0,
        averageSportsmanship: null,
        averageCommunication: null,
        averagePunctuality: null,
        averageOverall: null,
        wouldPlayAgainPercent: null,
      };
    }

    const average = (
      key: 'sportsmanship' | 'communication' | 'punctuality' | 'overall',
    ) => reviews.reduce((sum, r) => sum + r[key], 0) / reviewCount;
    const wouldPlayAgainCount = reviews.filter((r) => r.wouldPlayAgain).length;

    return {
      reviewCount,
      averageSportsmanship: average('sportsmanship'),
      averageCommunication: average('communication'),
      averagePunctuality: average('punctuality'),
      averageOverall: average('overall'),
      wouldPlayAgainPercent: Math.round(
        (wouldPlayAgainCount / reviewCount) * 100,
      ),
    };
  }
}
