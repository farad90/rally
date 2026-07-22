import { Controller, Get, Param, Query } from '@nestjs/common';
import { VenuesService } from './venues.service';

@Controller('venues')
export class VenuesController {
  constructor(private readonly venues: VenuesService) {}

  @Get(':venueId/availability')
  getAvailability(
    @Param('venueId') venueId: string,
    @Query('date') date: string,
  ) {
    return this.venues.getAvailability(venueId, date);
  }
}
