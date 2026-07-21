import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { AvatarSource } from '@prisma/client';

class SportLevelDto {
  @IsIn(['tennis', 'padel', 'pickleball'])
  sport!: 'tennis' | 'padel' | 'pickleball';

  @IsNumber()
  level!: number;
}

// PATCH /me/onboarding — mirrors completeOnboarding(data) in src/store/auth.ts.
export class OnboardingDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SportLevelDto)
  sports!: SportLevelDto[];

  @IsString()
  city!: string;

  @IsString()
  bio!: string;

  @IsOptional()
  @IsString()
  avatarUrl?: string | null;

  @IsOptional()
  @IsIn(['telegram', 'upload', 'initials'])
  avatarSource?: AvatarSource;
}
