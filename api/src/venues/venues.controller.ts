import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { VenuesService } from './venues.service';
import { CreateVenueDto } from './dto/create-venue.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';

@Controller('venues')
export class VenuesController {
  constructor(private readonly venues: VenuesService) {}

  @Get()
  list(@Query('q') q?: string, @Query('city') city?: string) {
    return this.venues.list(q, city);
  }

  @UseGuards(JwtAuthGuard)
  @Post()
  create(@CurrentUser() user: RequestUser, @Body() dto: CreateVenueDto) {
    return this.venues.create(user.userId, dto);
  }

  @Get(':venueId/availability')
  getAvailability(
    @Param('venueId') venueId: string,
    @Query('date') date: string,
  ) {
    return this.venues.getAvailability(venueId, date);
  }

  @Get(':venueId')
  getById(@Param('venueId') venueId: string) {
    return this.venues.getById(venueId);
  }
}
