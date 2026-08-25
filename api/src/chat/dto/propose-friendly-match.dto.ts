import { IsIn, IsInt, IsString, Max, Min, ValidateIf } from 'class-validator';

// v1 doc §8.1 — a lighter payload than schedule_proposal: format + how
// long the invite stays open, never a predefined date/time/venue. Capped
// at 7 days (168h) — generous for a "still open" invite while keeping the
// expiry sweep's own bounded lookback window (see
// FriendlyMatchExpiryService) meaningfully smaller than "forever".
export class ProposeFriendlyMatchDto {
  @IsIn(['singles', 'doubles'])
  format!: 'singles' | 'doubles';

  @IsInt()
  @Min(1)
  @Max(168)
  acceptanceDeadlineHours!: number;

  // Required only when format is 'doubles' — the proposer's own partner.
  // MessagesService.proposeFriendlyMatch does the further validation a
  // decorator can't express here (must be a real, distinct user, not the
  // DM's other member).
  @ValidateIf((o: ProposeFriendlyMatchDto) => o.format === 'doubles')
  @IsString()
  partnerUserId?: string;
}
