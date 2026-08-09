import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { OptionalCurrentUser } from '../auth/optional-current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { EventsService } from './events.service';

/**
 * Rally UX/Product PRD §8 — a dedicated Event page. Kept as its own
 * controller class (same `events` base path as `EventsController`, no
 * route collision since that one only ever matches the bare `events`
 * list route) rather than folded into `EventsController`, which carries
 * a class-level `@UseGuards(JwtAuthGuard)` requiring auth for every
 * route — this one needs `OptionalJwtAuthGuard` instead, so a
 * public-community Event stays readable by an anonymous viewer, same
 * shape as `CompetitionsController.get`.
 */
@Controller('events')
export class EventDetailController {
  constructor(private readonly events: EventsService) {}

  @UseGuards(OptionalJwtAuthGuard)
  @Get(':id')
  get(@Param('id') id: string, @OptionalCurrentUser() user?: RequestUser) {
    return this.events.getById(id, user?.userId ?? null);
  }
}
