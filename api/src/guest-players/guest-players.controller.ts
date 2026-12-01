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
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { GuestPlayersService } from './guest-players.service';
import {
  CreateGuestPlayerDto,
  UpdateGuestPlayerDto,
} from './dto/guest-player.dto';

@UseGuards(JwtAuthGuard)
@Controller('guest-players')
export class GuestPlayersController {
  constructor(private readonly guests: GuestPlayersService) {}

  @Get()
  list(@CurrentUser() user: RequestUser) {
    return this.guests.list(user.userId);
  }

  @Post()
  create(@CurrentUser() user: RequestUser, @Body() dto: CreateGuestPlayerDto) {
    return this.guests.create(user.userId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() dto: UpdateGuestPlayerDto,
  ) {
    return this.guests.update(user.userId, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.guests.remove(user.userId, id);
  }
}
