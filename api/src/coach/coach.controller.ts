import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CoachService } from './coach.service';
import { UpdateCoachProfileDto } from './dto/update-coach-profile.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';

@UseGuards(JwtAuthGuard)
@Controller()
export class CoachController {
  constructor(private readonly coach: CoachService) {}

  @Get('me/coach-profile')
  getMyProfile(@CurrentUser() user: RequestUser) {
    return this.coach.getMyProfile(user.userId);
  }

  @Post('me/coach-profile/activate')
  activate(@CurrentUser() user: RequestUser) {
    return this.coach.activate(user.userId);
  }

  @Patch('me/coach-profile')
  updateMyProfile(
    @CurrentUser() user: RequestUser,
    @Body() dto: UpdateCoachProfileDto,
  ) {
    return this.coach.updateMyProfile(user.userId, dto);
  }

  @Get('coaches')
  search(
    @Query('q') q?: string,
    @Query('sport') sport?: string,
    @Query('city') city?: string,
  ) {
    return this.coach.search({ q, sport, city });
  }

  @Get('coaches/:userId')
  getDetail(@Param('userId') userId: string) {
    return this.coach.getDetail(userId);
  }
}
