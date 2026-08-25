import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsPhoneNumber,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { AvatarSource, ChallengePolicy, Visibility } from '@prisma/client';
import { SportLevelDto } from './onboarding.dto';

/** Strips a leading '@' a user may have typed — stored handle is bare. */
const stripAt = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.replace(/^@/, '') : value;

class NotificationsDto {
  @IsOptional() @IsBoolean() challenges?: boolean;
  @IsOptional() @IsBoolean() messages?: boolean;
  @IsOptional() @IsBoolean() competitions?: boolean;
  @IsOptional() @IsBoolean() community?: boolean;
}

// PATCH /me — covers the individual setters src/store/auth.ts exposes
// (updateName, updateAvatar, setProfileVisibility, setCoachVisibility,
// setChallengePolicy, setNotificationPref, setUserLocale, updateCoverPhoto,
// setSocialLinks) as one resource-level partial update. All fields optional.
// calendarSystem is NOT one of them — see the field comment below.
export class UpdateMeDto {
  @IsOptional()
  @IsString()
  name?: string;

  // Rally UX/Product PRD §9 — always normalized lowercase before validation
  // (case-insensitive uniqueness is enforced by only ever storing/comparing
  // the lowercase form, see api/prisma/schema.prisma's User.username and
  // UsersService.updateMe's P2002 -> ConflictException handling).
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  )
  @Matches(/^[a-z0-9_]{3,30}$/)
  username?: string;

  @IsOptional()
  @IsString()
  avatarUrl?: string | null;

  @IsOptional()
  @IsIn(['telegram', 'upload', 'initials'])
  avatarSource?: AvatarSource;

  @IsOptional()
  @IsString()
  coverPhotoUrl?: string | null;

  @IsOptional()
  @Transform(stripAt)
  @Matches(/^[a-zA-Z0-9._]{1,30}$/)
  instagramHandle?: string;

  @IsOptional()
  @IsPhoneNumber()
  whatsappNumber?: string;

  @IsOptional()
  @Transform(stripAt)
  @Matches(/^[a-zA-Z0-9_]{5,32}$/)
  telegramUsername?: string;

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

  // calendarSystem is intentionally NOT settable here — it's derived from
  // `locale` server-side (users.service.ts's updateMe, via
  // getCalendarForLocale). See CLAUDE.md's Business Rules & Invariants.
  @IsOptional()
  @IsString()
  locale?: string;

  // Rally UX/Product PRD Phase 4 — Edit Profile. These three already exist
  // as User columns (set once at onboarding, OnboardingDto) — this is only
  // what makes them editable afterward via the same PATCH /me resource,
  // reusing OnboardingDto's own SportLevelDto shape rather than
  // redeclaring it.
  @IsOptional()
  @IsString()
  @MaxLength(280)
  bio?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SportLevelDto)
  sports?: SportLevelDto[];

  @IsOptional()
  @IsInt()
  @Min(13)
  @Max(120)
  age?: number;
}
