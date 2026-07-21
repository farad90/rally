import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  Min,
  ValidateNested,
} from 'class-validator';

class SetScoreDto {
  @IsInt() @Min(0) you!: number;
  @IsInt() @Min(0) opp!: number;
}

// Reporter-relative {you, opp} — same convention as /fixtures/:id/result
// (Phase 3) and src/store/chat.ts's SetScore.
export class PostScoreDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SetScoreDto)
  sets!: SetScoreDto[];
}
