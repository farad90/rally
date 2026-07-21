import { SportId } from './types';

/**
 * Match scoring format — v2.3 §2.0, relocated to the shared level per
 * v2.4 §1's correction ("was written during the Ladder discussion but was
 * never actually ladder-specific"). Every format picks one preset per
 * sport; the score-report keypad's validation is generated from this
 * config, never hardcoded per sport (CLAUDE.md hard rule).
 */
export type TennisPreset =
  'standardBestOf3' | 'bestOf3MatchTiebreak' | 'proSet';

export interface TennisScoringFormat {
  preset: TennisPreset;
  noAd: boolean;
}

export interface PadelScoringFormat {
  goldenPoint: boolean;
}

export interface PickleballScoringFormat {
  pointsToWin: 11 | 15 | 21;
  winBy2: boolean;
  gamesToWin: 1 | 2 | 3;
}

export type ScoringFormatConfig =
  | ({ sport: 'tennis' } & TennisScoringFormat)
  | ({ sport: 'padel' } & PadelScoringFormat)
  | ({ sport: 'pickleball' } & PickleballScoringFormat);

export function defaultScoringFormat(sport: SportId): ScoringFormatConfig {
  switch (sport) {
    case 'tennis':
      return { sport: 'tennis', preset: 'bestOf3MatchTiebreak', noAd: false };
    case 'padel':
      return { sport: 'padel', goldenPoint: true };
    case 'pickleball':
      return {
        sport: 'pickleball',
        pointsToWin: 11,
        winBy2: true,
        gamesToWin: 2,
      };
  }
}

/** How many sets/games a winner needs — used by ResultsService to validate a submitted score. */
export function setsToWin(config: ScoringFormatConfig): number {
  if (config.sport === 'tennis') return config.preset === 'proSet' ? 1 : 2;
  if (config.sport === 'padel') return 2;
  return config.gamesToWin;
}
