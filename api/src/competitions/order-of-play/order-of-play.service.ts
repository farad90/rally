import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { OrderOfPlayDto } from './order-of-play.dto';

/**
 * The organizer's order of play: which match is on which court, in what
 * order, and what each one waits for. Planning data only — it never touches
 * `Fixture.scheduledAt`/`status`, so no reporting deadline, notification or
 * Activity is created (those belong to ResultsService.scheduleFixture, which
 * needs an exact time and two known opponents; a plan must be able to place a
 * semi-final whose players are not decided yet).
 */
@Injectable()
export class OrderOfPlayService {
  constructor(private readonly prisma: PrismaService) {}

  /** Replaces the whole plan. A match left out of `slots` is unplanned. */
  async save(competitionId: string, userId: string, dto: OrderOfPlayDto) {
    const competition = await this.prisma.competition.findUnique({
      where: { id: competitionId },
      select: {
        createdByUserId: true,
        schedulingConfig: true,
        stages: {
          select: {
            type: true,
            fixtures: {
              select: { id: true, parentFixtureId: true, status: true },
            },
          },
        },
      },
    });
    if (!competition) throw new NotFoundException('Competition not found');
    if (competition.createdByUserId !== userId) {
      throw new ForbiddenException(
        'Only the organizer can set the order of play',
      );
    }
    if (competition.stages.some((s) => s.type === 'ladder')) {
      throw new BadRequestException(
        'A ladder has no order of play: its matches are arranged by the players',
      );
    }

    const courts = dto.courts.map((c) => c.trim());
    if (courts.some((c) => !c) || new Set(courts).size !== courts.length) {
      throw new BadRequestException(
        'Court names must be filled in and different',
      );
    }

    const planable = new Map(
      competition.stages
        .flatMap((s) => s.fixtures)
        // A team tie's rubbers are played inside the tie, not placed.
        .filter((f) => !f.parentFixtureId && f.status !== 'voided')
        .map((f) => [f.id, f] as const),
    );

    const seenFixtures = new Set<string>();
    const seenPlaces = new Set<string>();
    for (const slot of dto.slots) {
      if (!planable.has(slot.fixtureId)) {
        throw new BadRequestException(
          'A match does not belong to this competition',
        );
      }
      if (seenFixtures.has(slot.fixtureId)) {
        throw new BadRequestException('A match is placed twice');
      }
      seenFixtures.add(slot.fixtureId);
      if (!courts.includes(slot.court)) {
        throw new BadRequestException(`Unknown court "${slot.court}"`);
      }
      const place = `${slot.day}|${slot.court}|${slot.seq}`;
      if (seenPlaces.has(place)) {
        throw new BadRequestException('Two matches share one place on a court');
      }
      seenPlaces.add(place);
      if (slot.kind === 'after' ? slot.time : !slot.time) {
        throw new BadRequestException(
          slot.kind === 'after'
            ? 'A match that follows another has no time of its own'
            : 'A start or "not before" needs a time',
        );
      }
    }

    // The first match of a court's day has nothing to follow.
    const firstOf = new Map<string, { seq: number; kind: string }>();
    for (const slot of dto.slots) {
      const key = `${slot.day}|${slot.court}`;
      const cur = firstOf.get(key);
      if (!cur || slot.seq < cur.seq)
        firstOf.set(key, { seq: slot.seq, kind: slot.kind });
    }
    if ([...firstOf.values()].some((f) => f.kind === 'after')) {
      throw new BadRequestException(
        'The first match of a court needs a start time, not "followed by"',
      );
    }

    const config = (competition.schedulingConfig ?? {}) as Record<
      string,
      unknown
    >;
    const writes: Prisma.PrismaPromise<unknown>[] = [
      this.prisma.competition.update({
        where: { id: competitionId },
        data: {
          schedulingConfig: {
            ...config,
            courts,
            matchMinutes: dto.matchMinutes,
          },
        },
      }),
      ...[...planable.keys()].map((id) => {
        const slot = dto.slots.find((s) => s.fixtureId === id);
        return this.prisma.fixture.update({
          where: { id },
          data: {
            playSlot: slot
              ? {
                  day: slot.day,
                  court: slot.court,
                  seq: slot.seq,
                  kind: slot.kind,
                  ...(slot.time ? { time: slot.time } : {}),
                }
              : Prisma.DbNull,
          },
        });
      }),
    ];
    await this.prisma.$transaction(writes);
    return { saved: dto.slots.length };
  }
}
