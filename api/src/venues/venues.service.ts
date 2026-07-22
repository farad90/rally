import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface VenueAvailabilityDto {
  venueId: string;
  date: string; // YYYY-MM-DD
  busy: Array<{ court: string | null; hour: number }>;
}

/**
 * Stage 8 deliverable 1 — the "court/time conflict-check" the schedule-
 * proposal flow needs (BACKEND-DONE.md finding #8: dropped outright at
 * Stage 7.5, no real endpoint existed to defer to). There is no `Venue`
 * entity anywhere in the schema — `Fixture.venueId`/`court` are free UGC
 * strings the frontend's local `VENUES` mock ids resolve against
 * (src/store/chat.ts) — so "availability" here means real busy slots
 * derived from real Fixture rows at that venueId, not a lookup against a
 * venue record that doesn't exist. Not a general booking system: read-only,
 * scoped to a single venueId + calendar day.
 *
 * Local server time throughout (`new Date(y, m, d)`, `.getHours()`),
 * matching `chat/messages.service.ts`'s `slotToDate` — the same
 * construction that actually populates `Fixture.scheduledAt` when a
 * schedule proposal is confirmed. Using UTC here instead would silently
 * misalign with that write path on any server not running in UTC.
 */
@Injectable()
export class VenuesService {
  constructor(private readonly prisma: PrismaService) {}

  async getAvailability(
    venueId: string,
    date: string,
  ): Promise<VenueAvailabilityDto> {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? '');
    if (!match) {
      throw new BadRequestException('date must be a valid YYYY-MM-DD string');
    }
    const [, year, month, day] = match;
    const start = new Date(Number(year), Number(month) - 1, Number(day));
    if (Number.isNaN(start.getTime())) {
      throw new BadRequestException('date must be a valid YYYY-MM-DD string');
    }
    const end = new Date(start);
    end.setDate(end.getDate() + 1);

    const fixtures = await this.prisma.fixture.findMany({
      where: {
        venueId,
        scheduledAt: { gte: start, lt: end },
        status: { in: ['scheduled', 'played'] },
      },
      select: { court: true, scheduledAt: true },
      orderBy: { scheduledAt: 'asc' },
    });

    return {
      venueId,
      date,
      busy: fixtures.map((f) => ({
        court: f.court,
        hour: f.scheduledAt!.getHours(),
      })),
    };
  }
}
