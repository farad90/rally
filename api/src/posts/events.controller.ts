import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { EventsService } from './events.service';
import { CreateEventDto } from './dto/create-event.dto';
import { RsvpEventDto } from './dto/rsvp-event.dto';

@UseGuards(JwtAuthGuard)
@Controller()
export class EventsController {
  constructor(private readonly events: EventsService) {}

  // Discovery/search — Roadmap V2 follow-up. Every caller into this
  // controller is already authenticated (class-level guard), so this
  // always resolves the caller's own private-community memberships too.
  @Get('events')
  list(
    @CurrentUser() user: RequestUser,
    @Query('q') q?: string,
    @Query('communityId') communityId?: string,
    @Query('sportId') sportId?: string,
  ) {
    return this.events.list(user.userId, { q, communityId, sportId });
  }

  @Post('communities/:communityId/events')
  create(
    @Param('communityId') communityId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: CreateEventDto,
  ) {
    return this.events.create(communityId, user.userId, {
      ...dto,
      startAt: new Date(dto.startAt),
    });
  }

  @Post('events/:eventId/rsvp')
  rsvp(
    @Param('eventId') eventId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: RsvpEventDto,
  ) {
    return this.events.rsvp(eventId, user.userId, dto.status);
  }
}
