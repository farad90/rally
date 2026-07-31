import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { RelationshipsService } from './relationships.service';
import { RequestCoachingDto } from './dto/request-coaching.dto';
import { SetVisibilityDto } from './dto/set-visibility.dto';

// Phase 5 (Follow-Only Social Graph) removed `POST /relationships/connections`
// entirely — Connection is no longer a creatable feature, see
// CLAUDE.md's Phase 5 section. Every remaining route here is coaching-only
// in practice (`list`/`accept`/`decline`/`end`/`visibility` stay generic
// over `Relationship.type` purely so historical `connection` rows remain
// readable, per relationships.service.ts's own header comment) — nothing
// coaching-related changed.
@UseGuards(JwtAuthGuard)
@Controller('relationships')
export class RelationshipsController {
  constructor(private readonly relationships: RelationshipsService) {}

  @Post('coaching')
  requestCoaching(
    @CurrentUser() user: RequestUser,
    @Body() dto: RequestCoachingDto,
  ) {
    return this.relationships.requestCoaching(
      user.userId,
      dto.coachUserId,
      dto.studentUserId,
    );
  }

  @Get()
  list(
    @CurrentUser() user: RequestUser,
    @Query('type') type?: 'coaching' | 'connection',
    @Query('status') status?: string,
  ) {
    return this.relationships.listForUser(user.userId, type, status);
  }

  @Post(':id/accept')
  accept(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.relationships.accept(id, user.userId);
  }

  @Post(':id/decline')
  decline(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.relationships.decline(id, user.userId);
  }

  @Post(':id/end')
  end(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.relationships.end(id, user.userId);
  }

  @Patch(':id/visibility')
  setVisibility(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: SetVisibilityDto,
  ) {
    return this.relationships.setVisibility(id, user.userId, dto.visibility);
  }
}
