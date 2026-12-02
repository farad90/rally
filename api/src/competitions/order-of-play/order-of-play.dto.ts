import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export const SLOT_KINDS = ['at', 'notBefore', 'after'] as const;
export type SlotKind = (typeof SLOT_KINDS)[number];

export class SlotDto {
  @IsString()
  fixtureId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(40)
  court!: string;

  // The day of play, as the venue's calendar shows it.
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  day!: string;

  // Position on that court that day, 1 first.
  @IsInt()
  @Min(1)
  @Max(200)
  seq!: number;

  @IsIn(SLOT_KINDS)
  kind!: SlotKind;

  // Venue wall-clock. Required for 'at' and 'notBefore'; 'after' has none.
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  time?: string;
}

export class OrderOfPlayDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(16)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(40, { each: true })
  courts!: string[];

  // Used only to estimate the time of a "followed by" match.
  @IsInt()
  @Min(5)
  @Max(480)
  matchMinutes!: number;

  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => SlotDto)
  slots!: SlotDto[];
}
