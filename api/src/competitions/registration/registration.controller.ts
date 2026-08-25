import {
  Body,
  Controller,
  Delete,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser } from '../../auth/current-user.decorator';
import type { RequestUser } from '../../auth/current-user.decorator';
import { RegistrationService } from './registration.service';
import { JoinCompetitionDto } from './dto/join-competition.dto';

@UseGuards(JwtAuthGuard)
@Controller('competitions/:id/registration')
export class RegistrationController {
  constructor(private readonly registration: RegistrationService) {}

  @Post('join')
  join(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: JoinCompetitionDto,
  ) {
    return this.registration.join(id, user.userId, dto.partnerUserIds);
  }

  @Delete()
  leave(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.registration.leave(id, user.userId);
  }

  @Post(':entryId/approve')
  approve(
    @Param('id') id: string,
    @Param('entryId') entryId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.registration.approve(id, entryId, user.userId);
  }

  @Post(':entryId/decline')
  decline(
    @Param('id') id: string,
    @Param('entryId') entryId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.registration.decline(id, entryId, user.userId);
  }

  @Post('invite')
  invite(
    @Param('id') id: string,
    @Body('userId') targetUserId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.registration.invite(id, targetUserId, user.userId);
  }
}
