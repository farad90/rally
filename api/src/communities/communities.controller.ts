import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { OptionalCurrentUser } from '../auth/optional-current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { CommunitiesService } from './communities.service';
import { CreateCommunityDto } from './dto/create-community.dto';
import { AddMemberDto } from './dto/add-member.dto';
import { VerifyTelegramMemberDto } from './dto/verify-telegram-member.dto';
import { SetAdminPermissionsDto } from './dto/set-admin-permissions.dto';

@Controller('communities')
export class CommunitiesController {
  constructor(private readonly communities: CommunitiesService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  create(@CurrentUser() user: RequestUser, @Body() dto: CreateCommunityDto) {
    return this.communities.create(user.userId, dto);
  }

  @Get()
  list(@Query('search') search?: string, @Query('sport') sportId?: string) {
    return this.communities.list(search, sportId);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.communities.getById(id);
  }

  @UseGuards(OptionalJwtAuthGuard)
  @Get(':id/members')
  listMembers(
    @Param('id') id: string,
    @Query('status') status?: 'requested' | 'active' | 'left' | 'removed',
    @OptionalCurrentUser() user?: RequestUser,
  ) {
    return this.communities.listMembers(id, user?.userId ?? null, status);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/join')
  join(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.communities.join(id, user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id/membership')
  leave(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.communities.leave(id, user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/memberships/:membershipId/approve')
  approve(
    @Param('id') id: string,
    @Param('membershipId') membershipId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.communities.approveMembership(id, membershipId, user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/memberships/:membershipId/decline')
  decline(
    @Param('id') id: string,
    @Param('membershipId') membershipId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.communities.declineMembership(id, membershipId, user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/members')
  addMember(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: AddMemberDto,
  ) {
    return this.communities.addMember(id, dto.userId, user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id/members/:userId')
  removeMember(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.communities.removeMember(id, userId, user.userId);
  }

  // Rally UX/Product PRD §6 — Founder-only. Sets (or edits) a Member's
  // Admin permission grant; also covers promoting a plain Member to Admin
  // in the first place (CommunitiesService.setAdminPermissions).
  @UseGuards(JwtAuthGuard)
  @Patch(':id/members/:userId/permissions')
  setAdminPermissions(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: SetAdminPermissionsDto,
  ) {
    return this.communities.setAdminPermissions(
      id,
      userId,
      dto.permissions,
      user.userId,
    );
  }

  // Founder-only — demotes an Admin back to a plain Member.
  @UseGuards(JwtAuthGuard)
  @Delete(':id/members/:userId/admin')
  removeAdmin(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.communities.removeAdmin(id, userId, user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/telegram/verify-member')
  verifyTelegramMember(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: VerifyTelegramMemberDto,
  ) {
    return this.communities.verifyTelegramMember(
      id,
      user.userId,
      dto.telegramUserId,
    );
  }
}
