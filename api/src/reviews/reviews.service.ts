import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma, Review } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { assertPlayedEachOther } from './match-eligibility';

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

  async create(
    reviewerUserId: string,
    dto: CreateReviewDto,
  ): Promise<ReviewDto> {
    if (dto.reviewedUserId === reviewerUserId) {
      throw new BadRequestException('Cannot review yourself');
    }

    // Rally UX/Product PRD Phase 4 — extracted into match-eligibility.ts so
    // PlayerTraitsService can reuse byte-identical eligibility semantics;
    // zero behavior change here (see reviews.service.spec.ts).
    await assertPlayedEachOther(
      this.prisma,
      reviewerUserId,
      dto.reviewedUserId,
      dto.matchRef,
      dto.matchRefType,
    );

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
