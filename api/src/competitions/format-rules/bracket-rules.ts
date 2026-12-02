/**
 * Bracket family — v2.4 §2. All five variants share ONE base field set
 * (§2.1); each variant adds exactly one field (§2.2-§2.5). Do not
 * duplicate the base set per variant — one interface, a `variant`
 * discriminator, and the variant-specific fields stay optional.
 */
export type BracketVariant =
  'single' | 'double' | 'compass' | 'consolation' | 'feedIn';
export type CompassDirection = 'East' | 'West' | 'North' | 'South';

export interface BracketRules {
  variant: BracketVariant;

  // §2.1 base (Single Elimination)
  drawSize?: number; // auto from registered entries (next power of 2) if omitted
  byePolicy: 'topSeedsFirst' | 'random';
  seedingMethod:
    'randomDraw' | 'ratingBased' | 'organizerManualSeed' | 'protectedSeeding';
  numberOfProtectedSeeds: number;
  consolationMatch: boolean; // 3rd-place playoff
  matchDeadlinePerRoundDays: number;

  // §1 shared fields for organizer-scheduled fixtures
  walkoverPolicy: 'opponentAdvances' | 'organizerReview';
  resultReportingWindowHours: number;

  // Qualifying round (Single Elimination only): how many players come out of
  // it into the main draw. A power of two, since the qualifying draw is a
  // knockout cut off after enough rounds to leave exactly this many.
  qualifiers?: number;

  // §2.2 Double Elimination
  bracketResetOnFinal?: boolean;
  // §2.3 Compass Draw
  compassDirections?: CompassDirection[];
  // §2.4 Consolation Draw
  consolationEntryRounds?: number[];
  // §2.5 Feed-in Draw (supersedes §2.4 when both would apply)
  feedInRounds?: number[];
}

export function defaultBracketRules(
  variant: BracketVariant = 'single',
): BracketRules {
  const base: BracketRules = {
    variant,
    byePolicy: 'topSeedsFirst',
    seedingMethod: 'protectedSeeding',
    numberOfProtectedSeeds: 4,
    consolationMatch: false,
    matchDeadlinePerRoundDays: 3,
    walkoverPolicy: 'opponentAdvances',
    resultReportingWindowHours: 48,
  };
  if (variant === 'double') return { ...base, bracketResetOnFinal: false };
  if (variant === 'compass')
    return { ...base, compassDirections: ['East', 'West'] };
  if (variant === 'consolation')
    return { ...base, consolationEntryRounds: [1] };
  if (variant === 'feedIn') return { ...base, feedInRounds: [1, 2] };
  return base;
}
