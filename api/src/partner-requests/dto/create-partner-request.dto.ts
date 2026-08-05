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

export class CreatePartnerRequestDto {
  @IsString()
  sportId!: string;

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

  @IsIn(['singles', 'doubles'])
  format!: 'singles' | 'doubles';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(3)
  playersNeeded!: number;
}
