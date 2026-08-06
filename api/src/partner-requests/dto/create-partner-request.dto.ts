import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

// v1 doc §9.1 — "Available is a property, not a separate feature": a
// brand-new axis, no prior enum value in this schema to extend.
const PURPOSES = [
  'match',
  'practiceRally',
  'friendlyGame',
  'training',
] as const;
export type PartnerRequestPurposeDto = (typeof PURPOSES)[number];

export class CreatePartnerRequestDto {
  @IsString()
  sportId!: string;

  // Optional, default 'match' — mirrors the schema's own @default so an
  // older/unaware caller (or a future direct-API integration) still works
  // without this field.
  @IsOptional()
  @IsIn(PURPOSES)
  purpose?: PartnerRequestPurposeDto;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(7)
  levelMin!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(7)
  levelMax!: number;

  @IsISO8601()
  scheduledAt!: string;

  @IsOptional()
  @IsString()
  venueId?: string;

  // §9.1 — "Do you already have a court? Yes -> venueId, No -> city."
  // Exactly which one is set is a frontend radio choice; the service only
  // requires at least one (see PartnerRequestsService.create).
  @IsOptional()
  @IsString()
  city?: string;

  @IsIn(['singles', 'doubles', 'mixedDoubles'])
  format!: 'singles' | 'doubles' | 'mixedDoubles';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(3)
  playersNeeded!: number;
}
