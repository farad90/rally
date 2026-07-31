import {
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ActivityType } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { AdminActivitiesService } from './admin-activities.service';
import { AdminService } from './admin.service';

/**
 * Roadmap V2 C1 (Admin Web Panel v1, Phase A) — the admin-only surface, hit
 * exclusively by the separate admin/ Vite app, never the mobile app. Every
 * route here requires both a real Rally session (JwtAuthGuard) AND
 * isPlatformAdmin (AdminGuard) — order matters, AdminGuard reads
 * request.user which only JwtAuthGuard populates.
 */
@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly activities: AdminActivitiesService,
    private readonly admin: AdminService,
  ) {}

  /**
   * The admin app calls this right after login to confirm the account is
   * actually staff — a 403 here means "wrong account," not a silent
   * partial-permission state the frontend would otherwise have to guess at.
   */
  @Get('me')
  me(@CurrentUser() user: RequestUser) {
    return this.admin.getMe(user.userId);
  }

  @Get('activities')
  searchActivities(
    @Query('q') q?: string,
    @Query('type') type?: ActivityType,
    @Query('communityId') communityId?: string,
    @Query('includeDeleted') includeDeleted?: string,
    @Query('before') before?: string,
    @Query('limit') limit?: string,
  ) {
    return this.activities.search({
      q,
      type,
      communityId,
      includeDeleted: includeDeleted === 'true',
      before: before ? new Date(before) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Get('activities/:id')
  getActivity(@Param('id') id: string) {
    return this.activities.getById(id);
  }

  @Delete('activities/:id')
  deleteActivity(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.activities.softDelete(id, user.userId);
  }

  @Post('activities/:id/restore')
  restoreActivity(@Param('id') id: string) {
    return this.activities.restore(id);
  }
}
