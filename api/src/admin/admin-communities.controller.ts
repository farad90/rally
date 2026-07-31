import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { AdminCommunitiesService } from './admin-communities.service';
import { UpdateCommunityTelegramDto } from './dto/update-community-telegram.dto';

/**
 * Roadmap V2 C1 (Admin Web Panel v1, Phase B) — per-community Telegram
 * integration management. Split into its own file from admin.controller.ts
 * (Phase A) per this codebase's "one file per domain" convention, sharing
 * the same JwtAuthGuard + AdminGuard pair.
 */
@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('admin/communities')
export class AdminCommunitiesController {
  constructor(private readonly communities: AdminCommunitiesService) {}

  @Get()
  search(@Query('q') q?: string) {
    return this.communities.search(q);
  }

  @Get(':id')
  getById(@Param('id') id: string) {
    return this.communities.getById(id);
  }

  @Patch(':id/telegram')
  updateTelegram(
    @Param('id') id: string,
    @Body() dto: UpdateCommunityTelegramDto,
  ) {
    return this.communities.updateTelegram(id, dto);
  }

  @Get(':id/telegram/bridge-status')
  bridgeStatus(@Param('id') id: string) {
    return this.communities.bridgeStatus(id);
  }
}
