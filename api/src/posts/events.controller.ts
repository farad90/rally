import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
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
