/**
 * Box League — v2.4 §4.2. Reuses Round Robin's fields (§3.1) for
 * within-box play, plus box/cycle/promotion fields. A Box League
 * Competition seeds one `pool` Stage per box for the current cycle
 * (StandingsService.recomputePoolStandings handles each box's standings
 * unchanged); cross-cycle promote/relegate rollover is an organizer-
 * triggered fast-follow, same documented-boundary pattern as Ladder's
 * `topNKnockout`/Group+Knockout's advance step — not built this phase.
 */
import { Tiebreaker } from './pool-rules';

export interface BoxLeagueRules {
  // §3.1 base (Round Robin), reused for within-box play
  legs: 'single' | 'double';
  pointsPerWin: number;
  pointsPerLoss: number;
  tiebreakerOrder: Tiebreaker[];

  // §1 shared fields for organizer-scheduled fixtures
  walkoverPolicy: 'opponentAdvances' | 'organizerReview';
  resultReportingWindowHours: number;

  // §4.2 box/cycle fields
  boxSize: number;
  numberOfBoxes?: number; // auto from capacity ÷ boxSize if omitted
  cycleLengthDays: number;
  promoteCount: number;
  relegateCount: number;
}

export function defaultBoxLeagueRules(): BoxLeagueRules {
  return {
    legs: 'single',
    pointsPerWin: 1,
    pointsPerLoss: 0,
    tiebreakerOrder: ['headToHead', 'setRatio', 'gameRatio', 'random'],
    walkoverPolicy: 'opponentAdvances',
    resultReportingWindowHours: 48,
    boxSize: 4,
    cycleLengthDays: 21,
    promoteCount: 1,
    relegateCount: 1,
  };
}
