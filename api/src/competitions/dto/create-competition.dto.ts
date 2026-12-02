import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  Min,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { EntryType, FormatType, StageType } from '@prisma/client';

/** A participant without an account: either one of the organizer's saved
 *  guests (`guestPlayerId`) or a new one (`name`, optional `phone`). */
class GuestRefDto {
  @IsOptional()
  @IsString()
  guestPlayerId?: string;

  @ValidateIf((o: GuestRefDto) => !o.guestPlayerId)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  nameEn?: string;

  @IsOptional()
  @IsString()
  phone?: string;
}

class EntryInputDto {
  @IsIn(['player', 'pair', 'team'])
  type!: EntryType;

  @IsArray()
  @IsString({ each: true })
  memberUserIds!: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GuestRefDto)
  guests?: GuestRefDto[];

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsNumber()
  rating?: number;

  @IsOptional()
  @IsNumber()
  seed?: number;

  /** Plays the qualifying round instead of entering the main draw directly
   *  (only meaningful with `formatRulesConfig.qualifiers`). */
  @IsOptional()
  @IsBoolean()
  qualifying?: boolean;

  /** Group stage only: the group this entry is placed in (0 = group A). Either
   *  every entry carries one (a hand-made draw) or none does. */
  @IsOptional()
  @IsInt()
  @Min(0)
  group?: number;
}

/**
 * One stage of a `custom` composition (v2.4 §7) — the organizer builds the
 * stage graph directly, so there's no fixed rules shape here, just a stage
 * type + that type's config (validated the same way each type's config is
 * validated on its own, via `resolveFormatRulesConfig`). Only `stages[0]`
 * is seeded with real entries/fixtures at creation time (from the DTO's
 * top-level `entries`); later stages are placeholders + a ProgressionRule,
 * populated once the prior stage's `fromCondition` is met — the same
 * organizer-triggered-advance pattern Group+Knockout already uses.
 */
class CustomStageInputDto {
  @IsIn(['ladder', 'bracket', 'pool', 'swiss'])
  type!: StageType;

  @IsOptional() @IsObject() config?: Record<string, unknown>;

  /** How entries reach this stage from the previous one — e.g. `{ type: 'top-n-exit', n: 8 }` or `{ type: 'winner-advances' }`. Ignored on stages[0]. */
  @IsOptional() @IsObject() fromCondition?: Record<string, unknown>;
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

  /** false = "link only", left out of discovery. Defaults to true inside a
   *  community and false for a standalone competition. */
  @IsOptional()
  @IsBoolean()
  listed?: boolean;

  @IsIn([
    'ladder',
    'bracket',
    'pool',
    'swiss',
    'team',
    'league',
    'box',
    'custom',
  ])
  formatType!: FormatType;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EntryInputDto)
  entries!: EntryInputDto[];

  /** `formatType: 'custom'` only — the composed stage graph (§7). */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CustomStageInputDto)
  stages?: CustomStageInputDto[];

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
