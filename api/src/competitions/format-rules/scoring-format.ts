import { SportId } from './types';

/**
 * Match scoring format — v2.3 §2.0, relocated to the shared level per
 * v2.4 §1's correction ("was written during the Ladder discussion but was
 * never actually ladder-specific"). Every format picks one preset per
 * sport; the score-report keypad's validation is generated from this
 * config, never hardcoded per sport (CLAUDE.md hard rule).
 */
export type TennisPreset =
  | 'standardBestOf3'
  | 'bestOf3MatchTiebreak'
  | 'proSet'
  // One set to six games (7-5 / 7-6 after a tiebreak), no deciding set.
  | 'singleSet';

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

// One entry per sport, per CLAUDE.md's "a new sport costs one config entry,
// never a service change" rule — a plain data table, not an if/switch on
// `sport`, so adding sport #4 means adding a key here, nothing else.
const DEFAULT_SCORING_FORMAT: { [S in SportId]: () => ScoringFormatConfig } = {
  tennis: () => ({
    sport: 'tennis',
    preset: 'bestOf3MatchTiebreak',
    noAd: false,
  }),
  padel: () => ({ sport: 'padel', goldenPoint: true }),
  pickleball: () => ({
    sport: 'pickleball',
    pointsToWin: 11,
    winBy2: true,
    gamesToWin: 2,
  }),
};

export function defaultScoringFormat(sport: SportId): ScoringFormatConfig {
  return DEFAULT_SCORING_FORMAT[sport]();
}

/**
 * Generic (sport-agnostic) validation parameters, resolved from a
 * ScoringFormatConfig ONCE here via the data table below — score-validation.ts
 * and any other consumer read only these fields, never `config.sport`
 * (CLAUDE.md: "no if (sport === ...) anywhere" — that includes consumption
 * code re-deriving sport-specific behavior, not just this resolution step).
 */
export type ScoringModel = 'sets' | 'points';

export interface ResolvedScoringRules {
  model: ScoringModel;
  unitsToWin: number; // sets needed (sets model) or games needed (points model)
  isProSet: boolean; // sets model only: first-to-8/10 win-by-2, no standard tiebreak
  matchTiebreakDecider: boolean; // sets model only: 10-pt breaker replaces the deciding set
  pointsToWin: number; // points model only
  winBy2: boolean; // points model only
}

const RESOLVE_SCORING_RULES: {
  [S in SportId]: (
    config: Extract<ScoringFormatConfig, { sport: S }>,
  ) => ResolvedScoringRules;
} = {
  tennis: (config) => ({
    model: 'sets',
    unitsToWin:
      config.preset === 'proSet' || config.preset === 'singleSet' ? 1 : 2,
    isProSet: config.preset === 'proSet',
    matchTiebreakDecider: config.preset === 'bestOf3MatchTiebreak',
    pointsToWin: 0,
    winBy2: true,
  }),
  padel: () => ({
    model: 'sets',
    unitsToWin: 2,
    isProSet: false,
    matchTiebreakDecider: false,
    pointsToWin: 0,
    winBy2: true,
  }),
  pickleball: (config) => ({
    model: 'points',
    unitsToWin: config.gamesToWin,
    isProSet: false,
    matchTiebreakDecider: false,
    pointsToWin: config.pointsToWin,
    winBy2: config.winBy2,
  }),
};

export function resolveScoringRules(
  config: ScoringFormatConfig,
): ResolvedScoringRules {
  // Indexing a mapped type by a union-typed key (config.sport) doesn't let
  // tsc verify the resulting function accepts the general union back — this
  // cast is load-bearing, not redundant. eslint's no-unnecessary-type-assertion
  // --fix disagrees and WILL delete it again on the next `npm run lint`,
  // breaking `nest build` with a real TS2345 — hence the disable comment,
  // not just the cast.
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
  const resolve = RESOLVE_SCORING_RULES[config.sport] as (
    config: ScoringFormatConfig,
  ) => ResolvedScoringRules;
  return resolve(config);
}

/** How many sets/games a winner needs — used by ResultsService to validate a submitted score. */
export function setsToWin(config: ScoringFormatConfig): number {
  return resolveScoringRules(config).unitsToWin;
}
