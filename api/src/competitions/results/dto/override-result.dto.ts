import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';

// Canonical entryA/entryB-relative — unlike SubmitResultDto's reporter-
// relative {you, opp}, there's no "reporter" for an organizer entering a
// result on someone else's behalf (stage 8.9 item 2.4).
class TiebreakDto {
  @IsInt() @Min(0) a!: number;
  @IsInt() @Min(0) b!: number;
}

class SetScoreDto {
  @IsInt() @Min(0) a!: number;
  @IsInt() @Min(0) b!: number;

  /** Tiebreak points of a set that finished 7-6. */
  @IsOptional()
  @ValidateNested()
  @Type(() => TiebreakDto)
  tb?: TiebreakDto;
}

export class OverrideResultDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SetScoreDto)
  sets!: SetScoreDto[];
}
