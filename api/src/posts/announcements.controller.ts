import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { AnnouncementsService } from './announcements.service';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';

@UseGuards(JwtAuthGuard)
@Controller()
export class AnnouncementsController {
  constructor(private readonly announcements: AnnouncementsService) {}

  @Post('communities/:communityId/announcements')
  create(
    @Param('communityId') communityId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: CreateAnnouncementDto,
  ) {
    return this.announcements.create(communityId, user.userId, dto);
  }
}
