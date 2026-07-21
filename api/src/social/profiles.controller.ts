import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { OptionalCurrentUser } from '../auth/optional-current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { ProfileVisibilityService } from './profile-visibility.service';

@UseGuards(OptionalJwtAuthGuard)
@Controller('users')
export class ProfilesController {
  constructor(private readonly profileVisibility: ProfileVisibilityService) {}

  @Get(':id/profile')
  getProfile(
    @Param('id') id: string,
    @OptionalCurrentUser() user?: RequestUser,
  ) {
    return this.profileVisibility.getVisibleProfile(user?.userId ?? null, id);
  }
}
