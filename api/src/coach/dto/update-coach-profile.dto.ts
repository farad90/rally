import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

class SportLevelDto {
  @IsIn(['tennis', 'padel', 'pickleball'])
  sport!: 'tennis' | 'padel' | 'pickleball';

  @IsNumber()
  level!: number;
}

// PATCH /me/coach-profile — every field optional (partial update), same
// convention as UpdateMeDto. `languages` mirrors src/types/engine.ts's
// LanguageCode; `venues` is free-form UGC (no club-page/venue directory to
// validate against, per B7's own finding that no Venue entity exists).
export class UpdateCoachProfileDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SportLevelDto)
  sportsCoached?: SportLevelDto[];

  @IsOptional()
  @IsInt()
  @Min(0)
  experienceYears?: number;

  @IsOptional()
  @IsArray()
  @IsIn(['en', 'fa', 'ar', 'tr', 'de'], { each: true })
  languages?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  venues?: string[];

  @IsOptional()
  @IsBoolean()
  certificationOnFile?: boolean;
}
