import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';

// Matches src/store/chat.ts's SetScore { you, opp } — reporter-relative,
// not entryA/entryB-relative, because that's the shape Stage 4's
// score_submission structured message already sends (Phase 6 wires that
// message to this same endpoint). The service translates you/opp into
// the fixture's canonical entryA/entryB-relative storage.
class TiebreakDto {
  @IsInt() @Min(0) you!: number;
  @IsInt() @Min(0) opp!: number;
}

class SetScoreDto {
  @IsInt() @Min(0) you!: number;
  @IsInt() @Min(0) opp!: number;

  /** Tiebreak points of a set that finished 7-6 (reporter-relative). */
  @IsOptional()
  @ValidateNested()
  @Type(() => TiebreakDto)
  tb?: TiebreakDto;
}

export class SubmitResultDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SetScoreDto)
  sets!: SetScoreDto[];
}
