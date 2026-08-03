import { Body, Controller, Delete, Post, UseGuards } from '@nestjs/common';
import { IsString, MinLength } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { NotificationsService } from './notifications.service';

export class RegisterPushTokenDto {
  @IsString()
  @MinLength(1)
  token!: string;
}

/**
 * Roadmap V2 A12/1.2 — device push-token registration, a sibling
 * resource to /me/notifications (same JwtAuthGuard/@CurrentUser pattern
 * as every other /me/* controller). A dedicated small controller rather
 * than folding into NotificationsController — registering a device and
 * reading the notification feed are unrelated concerns that happen to
 * share a service.
 */
@UseGuards(JwtAuthGuard)
@Controller('me/push-token')
export class PushTokenController {
  constructor(private readonly notifications: NotificationsService) {}

  @Post()
  register(
    @Body() dto: RegisterPushTokenDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.notifications.registerPushToken(user.userId, dto.token);
  }

  @Delete()
  unregister(
    @Body() dto: RegisterPushTokenDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.notifications.unregisterPushToken(user.userId, dto.token);
  }
}
