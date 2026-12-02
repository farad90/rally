import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { mediaMulterOptions } from '../media/multer.config';
import { MulterExceptionFilter } from '../media/multer-exception.filter';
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

  // Same limits as a profile photo: JPG/PNG/WEBP, 5MB.
  @UseFilters(MulterExceptionFilter)
  @Post(':id/avatar')
  @UseInterceptors(FileInterceptor('file', mediaMulterOptions('avatars')))
  uploadAvatar(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('No file uploaded');
    return this.guests.setAvatar(user.userId, id, file.publicUrl!);
  }

  @Delete(':id/avatar')
  removeAvatar(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.guests.setAvatar(user.userId, id, null);
  }

  @Delete(':id')
  remove(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.guests.remove(user.userId, id);
  }
}
