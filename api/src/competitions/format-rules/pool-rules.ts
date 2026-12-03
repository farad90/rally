/**
 * Pool family — v2.4 §3. Round Robin is the base (§3.1); Group+Knockout
 * extends it plus the bracket base fields for its knockout phase (§3.2).
 * Swiss (§3.3) is typed here for completeness but its engine logic is a
 * fast-follow (BACKEND-PROGRESS.md) — Phase 3 builds Round Robin +
 * Group+Knockout only, per the CLAUDE.md phase scope.
 */
export type PoolVariant = 'roundRobin' | 'groupKnockout' | 'swiss';
export type Tiebreaker =
  'headToHead' | 'setRatio' | 'gameRatio' | 'random' | 'buchholz';
export type CrossGroupSeeding = 'avoidSameGroupEarly' | 'straightSeeded';
/**
 * How the group winners meet in the knockout's first round. `bySeed` is the
 * standard draw (A1 plays the last winner, B1 the one before it).
 * `adjacentGroups` pairs neighbouring groups: A1-B1, C1-D1, ... — one
 * qualifier per group and a power-of-two number of groups only.
 */
export type KnockoutPairing = 'bySeed' | 'adjacentGroups';

export interface PoolRules {
  variant: PoolVariant;

  // §3.1 base (Round Robin)
  legs: 'single' | 'double';
  pointsPerWin: number;
  pointsPerLoss: number;
  tiebreakerOrder: Tiebreaker[];

  // §1 shared fields for organizer-scheduled fixtures
  walkoverPolicy: 'opponentAdvances' | 'organizerReview';
  resultReportingWindowHours: number;

  // §3.2 Group Stage + Knockout
  numberOfGroups?: number; // auto from capacity (~4/group) if omitted
  advancingPerGroup?: number;
  /** Entries the organizer put first among those level on every tiebreaker (best first). */
  tieOrder?: string[];
  crossGroupSeeding?: CrossGroupSeeding;
  knockoutPairing?: KnockoutPairing;

  // §3.3 Swiss (fast-follow — typed now, not engine-wired this phase)
  numberOfRounds?: number;
  byeHandling?: 'lowestUnpairedRanked' | 'random';
}

export function defaultPoolRules(
  variant: PoolVariant = 'roundRobin',
): PoolRules {
  const base: PoolRules = {
    variant,
    legs: 'single',
    pointsPerWin: 1,
    pointsPerLoss: 0,
    tiebreakerOrder: ['headToHead', 'setRatio', 'gameRatio', 'random'],
    walkoverPolicy: 'opponentAdvances',
    resultReportingWindowHours: 48,
  };
  if (variant === 'groupKnockout') {
    return {
      ...base,
      advancingPerGroup: 2,
      crossGroupSeeding: 'avoidSameGroupEarly',
    };
  }
  if (variant === 'swiss') {
    return {
      ...base,
      tiebreakerOrder: ['buchholz', 'headToHead', 'random'],
      byeHandling: 'lowestUnpairedRanked',
    };
  }
  return base;
}
