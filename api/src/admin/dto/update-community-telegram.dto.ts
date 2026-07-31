import { IsBoolean, IsOptional, IsString } from 'class-validator';

// PATCH /admin/communities/:id/telegram — every field optional (partial
// update). null explicitly clears telegramGroupId/telegramGroupLanguage
// (unlink); omitting a field leaves it unchanged. @IsOptional() skips the
// other decorators for both null and undefined, same convention as
// UpdateMeDto's own nullable optional fields (avatarUrl, coverPhotoUrl).
export class UpdateCommunityTelegramDto {
  @IsOptional()
  @IsString()
  telegramGroupId?: string | null;

  @IsOptional()
  @IsString()
  telegramGroupLanguage?: string | null;

  @IsOptional()
  @IsBoolean()
  telegramEnabled?: boolean;
}
