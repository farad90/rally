import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { AvatarSource } from '@prisma/client';

// Exported so UpdateMeDto (Rally UX/Product PRD Phase 4 — Edit Profile) can
// reuse the identical shape rather than redeclaring it.
export class SportLevelDto {
  @IsIn(['tennis', 'padel', 'pickleball'])
  sport!: 'tennis' | 'padel' | 'pickleball';

  @IsNumber()
  level!: number;
}

// PATCH /me/onboarding — mirrors completeOnboarding(data) in src/store/auth.ts.
// Every field is optional: onboarding is a skippable, progressive-profiling
// step (Rally's own signup flow redesign) — calling this endpoint with an
// empty body is a valid "skip for now," and just marks onboarded:true.
export class OnboardingDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SportLevelDto)
  sports?: SportLevelDto[];

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  bio?: string;

  @IsOptional()
  @IsInt()
  @Min(13)
  @Max(120)
  age?: number;

  @IsOptional()
  @IsString()
  avatarUrl?: string | null;

  @IsOptional()
  @IsIn(['telegram', 'upload', 'initials'])
  avatarSource?: AvatarSource;
}
