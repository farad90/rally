import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { PartnerRequestsService } from './partner-requests.service';
import { CreatePartnerRequestDto } from './dto/create-partner-request.dto';

@UseGuards(JwtAuthGuard)
@Controller('partner-requests')
export class PartnerRequestsController {
  constructor(private readonly partnerRequests: PartnerRequestsService) {}

  @Get()
  list(@Query('sportId') sportId?: string, @Query('status') status?: string) {
    return this.partnerRequests.list({ sportId, status });
  }

  @Post()
  create(
    @CurrentUser() user: RequestUser,
    @Body() dto: CreatePartnerRequestDto,
  ) {
    return this.partnerRequests.create(user.userId, dto);
  }

  @Post(':id/apply')
  apply(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.partnerRequests.apply(id, user.userId);
  }

  @Post(':id/accept/:applicantUserId')
  accept(
    @Param('id') id: string,
    @Param('applicantUserId') applicantUserId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.partnerRequests.accept(id, user.userId, applicantUserId);
  }

  @Post(':id/withdraw')
  withdraw(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.partnerRequests.withdraw(id, user.userId);
  }

  @Post(':id/remove/:targetUserId')
  remove(
    @Param('id') id: string,
    @Param('targetUserId') targetUserId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.partnerRequests.remove(id, user.userId, targetUserId);
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.partnerRequests.cancel(id, user.userId);
  }
}
