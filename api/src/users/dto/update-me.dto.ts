import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import {
  AvatarSource,
  CalendarSystem,
  ChallengePolicy,
  Visibility,
} from '@prisma/client';

class NotificationsDto {
  @IsOptional() @IsBoolean() challenges?: boolean;
  @IsOptional() @IsBoolean() messages?: boolean;
  @IsOptional() @IsBoolean() competitions?: boolean;
  @IsOptional() @IsBoolean() community?: boolean;
}

// PATCH /me — covers the individual setters src/store/auth.ts exposes
// (updateName, updateAvatar, setProfileVisibility, setCoachVisibility,
// setChallengePolicy, setNotificationPref, setCalendarSystemPref,
// setUserLocale) as one resource-level partial update. All fields optional.
export class UpdateMeDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  avatarUrl?: string | null;

  @IsOptional()
  @IsIn(['telegram', 'upload', 'initials'])
  avatarSource?: AvatarSource;

  @IsOptional()
  @IsIn(['public', 'private'])
  profileVisibility?: Visibility;

  @IsOptional()
  @IsIn(['public', 'private'])
  coachVisibility?: Visibility;

  @IsOptional()
  @IsIn(['anyone', 'connections'])
  challengePolicy?: ChallengePolicy;

  @IsOptional()
  @ValidateNested()
  @Type(() => NotificationsDto)
  notifications?: NotificationsDto;

  @IsOptional()
  @IsIn(['gregorian', 'jalali'])
  calendarSystem?: CalendarSystem;

  @IsOptional()
  @IsString()
  locale?: string;
}
