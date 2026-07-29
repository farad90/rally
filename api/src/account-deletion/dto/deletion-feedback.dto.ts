import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

const REASON_CODES = [
  'not_useful',
  'privacy_concern',
  'found_alternative',
  'other',
] as const;
const ACTIONS = ['deactivate', 'full_delete'] as const;

export class DeletionFeedbackDto {
  @IsIn(REASON_CODES)
  reasonCode!: (typeof REASON_CODES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reasonText?: string;

  @IsIn(ACTIONS)
  action!: (typeof ACTIONS)[number];
}
