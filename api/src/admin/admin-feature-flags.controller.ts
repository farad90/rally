import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { AdminFeatureFlagsService } from './admin-feature-flags.service';
import { CreateFeatureFlagDto } from './dto/create-feature-flag.dto';
import { UpdateFeatureFlagDto } from './dto/update-feature-flag.dto';

/**
 * Roadmap V2 C4 (Feature flags system) — staff-only CRUD, split into its
 * own file per this codebase's "one file per domain" convention, same
 * JwtAuthGuard + AdminGuard pair as every other admin controller.
 */
@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('admin/feature-flags')
export class AdminFeatureFlagsController {
  constructor(private readonly featureFlags: AdminFeatureFlagsService) {}

  @Get()
  list() {
    return this.featureFlags.list();
  }

  @Get(':key')
  getByKey(@Param('key') key: string) {
    return this.featureFlags.getByKey(key);
  }

  @Post()
  create(@Body() dto: CreateFeatureFlagDto) {
    return this.featureFlags.create(dto);
  }

  @Patch(':key')
  update(@Param('key') key: string, @Body() dto: UpdateFeatureFlagDto) {
    return this.featureFlags.update(key, dto);
  }

  @Delete(':key')
  remove(@Param('key') key: string) {
    return this.featureFlags.remove(key);
  }
}
