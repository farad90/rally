import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CoachVerificationStatus } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { AdminCoachVerificationsService } from './admin-coach-verifications.service';
import {
  VerifyCoachDto,
  RejectCoachDto,
} from './dto/coach-verification-decision.dto';

/**
 * Roadmap V2 C1 (Admin Web Panel v1, Phase C) — the coach verification
 * queue. Split into its own file per this codebase's "one file per domain"
 * convention, sharing the same JwtAuthGuard + AdminGuard pair as every
 * other admin controller.
 */
@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('admin/coach-verifications')
export class AdminCoachVerificationsController {
  constructor(private readonly verifications: AdminCoachVerificationsService) {}

  @Get()
  search(@Query('status') status?: CoachVerificationStatus) {
    return this.verifications.search(status);
  }

  @Get(':userId')
  getByUserId(@Param('userId') userId: string) {
    return this.verifications.getByUserId(userId);
  }

  @Post(':userId/verify')
  verify(
    @Param('userId') userId: string,
    @CurrentUser() admin: RequestUser,
    @Body() dto: VerifyCoachDto,
  ) {
    return this.verifications.verify(userId, admin.userId, dto.notes);
  }

  @Post(':userId/reject')
  reject(
    @Param('userId') userId: string,
    @CurrentUser() admin: RequestUser,
    @Body() dto: RejectCoachDto,
  ) {
    return this.verifications.reject(userId, admin.userId, dto.notes);
  }
}
