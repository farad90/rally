/**
 * League (season) — v2.4 §4.1. Reuses Round Robin's points/tiebreaker
 * fields (§3.1) verbatim for actual match standings — a League Stage is a
 * `pool` Stage under the hood (StandingsService.recomputePoolStandings
 * already handles it, no new engine code), plus season-scheduling fields
 * on top. Do not duplicate the RR base fields per family, per CLAUDE.md.
 */
import { Tiebreaker } from './pool-rules';

export interface RestPeriod {
  start: string; // ISO date
  end: string; // ISO date
}

export interface LeagueRules {
  // §3.1 base (Round Robin), reused verbatim
  legs: 'single' | 'double';
  pointsPerWin: number;
  pointsPerLoss: number;
  tiebreakerOrder: Tiebreaker[];

  // §1 shared fields for organizer-scheduled fixtures
  walkoverPolicy: 'opponentAdvances' | 'organizerReview';
  resultReportingWindowHours: number;

  // §4.1 season scheduling
  seasonStartDate: string; // ISO date, organizer-set
  seasonEndDate: string; // ISO date, organizer-set
  matchdaysPerWeek: number;
  autoGenerateSchedule: boolean;
  restPeriods?: RestPeriod[];
}

/**
 * Season dates have no universal default (they're organizer-set per the
 * doc) — the preset still needs to ship pre-filled per CLAUDE.md's
 * "never a wall of blank fields" rule, so this seeds a plausible 10-week
 * season starting today; the organizer edits the dates like anything else.
 */
export function defaultLeagueRules(now: Date = new Date()): LeagueRules {
  const start = new Date(now);
  const end = new Date(now);
  end.setDate(end.getDate() + 70); // ~10 weeks
  return {
    legs: 'single',
    pointsPerWin: 1,
    pointsPerLoss: 0,
    tiebreakerOrder: ['headToHead', 'setRatio', 'gameRatio', 'random'],
    walkoverPolicy: 'opponentAdvances',
    resultReportingWindowHours: 48,
    seasonStartDate: start.toISOString().slice(0, 10),
    seasonEndDate: end.toISOString().slice(0, 10),
    matchdaysPerWeek: 1,
    autoGenerateSchedule: true,
  };
}
