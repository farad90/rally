import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateVenueDto } from './dto/create-venue.dto';

export interface VenueAvailabilityDto {
  venueId: string;
  date: string; // YYYY-MM-DD
  busy: Array<{ court: string | null; hour: number }>;
}

/**
 * Stage 8 deliverable 1 — the "court/time conflict-check" the schedule-
 * proposal flow needs (BACKEND-DONE.md finding #8: dropped outright at
 * Stage 7.5, no real endpoint existed to defer to).
 *
 * Roadmap V2 follow-up — a real `Venue` directory now exists (previously
 * there was none; `Fixture.venueId`/`court` were free UGC strings the
 * frontend resolved against a local 3-item hardcoded mock list). `create`/
 * `list`/`getById` below back that directory. `Fixture.venueId` stays a
 * plain string (no migration there) — a soft reference to `Venue.id` by
 * convention, same as `getAvailability` below already treated it, not a DB
 * FK, since a Fixture can still carry an ad-hoc venue name with no
 * directory row behind it.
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

  /** Crowdsourced directory add — any authenticated user, same low-friction
   *  convention as this app's other UGC creation flows (partner requests,
   *  announcements). */
  create(userId: string, dto: CreateVenueDto) {
    return this.prisma.venue.create({
      data: {
        name: dto.name,
        city: dto.city,
        courts: dto.courts,
        communityId: dto.communityId,
        createdByUserId: userId,
      },
    });
  }

  list(search?: string, city?: string) {
    return this.prisma.venue.findMany({
      where: {
        ...(search
          ? { name: { contains: search, mode: 'insensitive' as const } }
          : {}),
        ...(city
          ? { city: { equals: city, mode: 'insensitive' as const } }
          : {}),
      },
      orderBy: { name: 'asc' },
    });
  }

  async getById(id: string) {
    const venue = await this.prisma.venue.findUnique({ where: { id } });
    if (!venue) throw new NotFoundException(`Venue ${id} not found`);
    return venue;
  }
}
