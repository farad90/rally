import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const TOUR_KEY_MAX_LENGTH = 100;

export interface TourProgressDto {
  tourKey: string;
  completedAt: Date;
  skipped: boolean;
}

/**
 * Phase 3 — Settings & Feature Additions: Onboarding Tour + Help Menu.
 *
 * `tourKey` is deliberately a free-form string, not validated against a
 * fixed enum/list — the whole point of `UserTourProgress` (see the Prisma
 * schema comment) is that future phases add new tours by adding an entry
 * to the frontend's `tours.config.ts` only, never a migration or a backend
 * change. The only server-side validation is "is this a reasonable
 * string" (non-empty, bounded length) — never "is this a known tour".
 */
@Injectable()
export class ToursService {
  constructor(private readonly prisma: PrismaService) {}

  async listProgress(userId: string): Promise<TourProgressDto[]> {
    const rows = await this.prisma.userTourProgress.findMany({
      where: { userId },
    });
    return rows.map((r) => ({
      tourKey: r.tourKey,
      completedAt: r.completedAt,
      skipped: r.skipped,
    }));
  }

  async upsertProgress(
    userId: string,
    tourKey: string,
    skipped: boolean,
  ): Promise<TourProgressDto> {
    this.assertValidTourKey(tourKey);
    const row = await this.prisma.userTourProgress.upsert({
      where: { userId_tourKey: { userId, tourKey } },
      update: { skipped, completedAt: new Date() },
      create: { userId, tourKey, skipped },
    });
    return {
      tourKey: row.tourKey,
      completedAt: row.completedAt,
      skipped: row.skipped,
    };
  }

  private assertValidTourKey(tourKey: string): void {
    if (!tourKey || !tourKey.trim() || tourKey.length > TOUR_KEY_MAX_LENGTH) {
      throw new BadRequestException('Invalid tourKey');
    }
  }
}
