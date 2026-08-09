import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsString,
} from 'class-validator';
import { PlayerTraitTag } from '@prisma/client';

const TRAIT_TAGS: PlayerTraitTag[] = [
  'competitive',
  'fair_play',
  'respectful',
  'positive',
  'strategic',
  'consistent',
  'fun_to_play_with',
  'good_partner',
  'communicative',
  'supportive',
  'reliable',
  'challenging',
];

// Rally UX/Product PRD Phase 4 — Player Traits, a variable-length tag
// selection (not a fixed 1-5 scale like Review). Same matchRef/matchRefType
// shape as CreateReviewDto — both go through the same
// assertPlayedEachOther eligibility check.
export class CreatePlayerTraitSubmissionDto {
  @IsString()
  ratedUserId!: string;

  @IsString()
  matchRef!: string;

  @IsIn(['fixture', 'activity'])
  matchRefType!: 'fixture' | 'activity';

  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsIn(TRAIT_TAGS, { each: true })
  traits!: PlayerTraitTag[];
}
