import {
  BadRequestException,
  Controller,
  Post,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { RequestUser } from '../auth/current-user.decorator';
import { UsersService } from '../users/users.service';
import { mediaMulterOptions } from './multer.config';
import { MulterExceptionFilter } from './multer-exception.filter';

// Profile/cover photo upload — Phase 1 bug fix (this was previously fully
// mocked, see app/settings/account.tsx and app/(onboarding)/photo.tsx).
// Lives under /me alongside the rest of the profile-editing surface
// (users.controller.ts), not a standalone /media resource, since a photo
// upload here always is a User field update, never a freestanding asset.
@UseGuards(JwtAuthGuard)
@UseFilters(MulterExceptionFilter)
@Controller('me')
export class MediaController {
  constructor(private readonly users: UsersService) {}

  @Post('avatar')
  @UseInterceptors(FileInterceptor('file', mediaMulterOptions('avatars')))
  async uploadAvatar(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: RequestUser,
  ) {
    if (!file) throw new BadRequestException('No file uploaded');
    // Roadmap V2 1.5 — publicUrl is set by ObjectStorageOrDiskEngine
    // regardless of which backend (S3-compatible storage or local disk)
    // actually handled the upload — see multer.config.ts.
    const avatarUrl = file.publicUrl!;
    return this.users.updateMe(user.userId, {
      avatarUrl,
      avatarSource: 'upload',
    });
  }

  @Post('cover-photo')
  @UseInterceptors(FileInterceptor('file', mediaMulterOptions('covers')))
  async uploadCoverPhoto(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: RequestUser,
  ) {
    if (!file) throw new BadRequestException('No file uploaded');
    const coverPhotoUrl = file.publicUrl!;
    return this.users.updateMe(user.userId, { coverPhotoUrl });
  }
}
