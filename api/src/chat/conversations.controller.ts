import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { ConversationsService } from './conversations.service';
import { OpenDmDto } from './dto/open-dm.dto';

@UseGuards(JwtAuthGuard)
@Controller('conversations')
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  @Get()
  list(@CurrentUser() user: RequestUser) {
    return this.conversations.listForUser(user.userId);
  }

  @Post('dm')
  openDm(@CurrentUser() user: RequestUser, @Body() dto: OpenDmDto) {
    return this.conversations.openOrCreateDm(user.userId, dto.targetUserId);
  }

  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.conversations.getByIdForUser(id, user.userId);
  }
}
