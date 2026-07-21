import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { EntryType, FormatType } from '@prisma/client';

class EntryInputDto {
  @IsIn(['player', 'pair', 'team'])
  type!: EntryType;

  @IsArray()
  @IsString({ each: true })
  memberUserIds!: string[];

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsNumber()
  rating?: number;

  @IsOptional()
  @IsNumber()
  seed?: number;
}

/**
 * POST /competitions — organizer supplies the entry list directly (v2's
 * `registrationConfig` group governs how future registrants join a
 * *running* competition; Phase 3 doesn't build a public open-registration
 * flow, so initial seeding works off the entries given at creation time).
 */
export class CreateCompetitionDto {
  @IsOptional()
  @IsString()
  communityId?: string;

  @IsString()
  sportId!: string;

  @IsString()
  name!: string;

  @IsIn(['ladder', 'bracket', 'pool', 'swiss', 'team'])
  formatType!: FormatType;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EntryInputDto)
  entries!: EntryInputDto[];

  @IsOptional() @IsObject() formatRulesConfig?: Record<string, unknown>;
  @IsOptional() @IsObject() scoringFormatConfig?: Record<string, unknown>;
  @IsOptional() @IsObject() divisionConfig?: Record<string, unknown>;
  @IsOptional() @IsObject() registrationConfig?: Record<string, unknown>;
  @IsOptional() @IsObject() schedulingConfig?: Record<string, unknown>;
  @IsOptional() @IsObject() rankingConfig?: Record<string, unknown>;
  @IsOptional() @IsObject() venuesConfig?: Record<string, unknown>;
  @IsOptional() @IsObject() officialsConfig?: Record<string, unknown>;
  @IsOptional() @IsObject() statisticsConfig?: Record<string, unknown>;
}
