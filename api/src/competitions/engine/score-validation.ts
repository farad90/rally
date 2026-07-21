import { ScoringFormatConfig, setsToWin } from '../format-rules/scoring-format';

export interface SetScore {
  a: number;
  b: number;
}

export interface ValidatedScore {
  winner: 'a' | 'b';
  setsWonByA: number;
  setsWonByB: number;
}

function isValidProSet(set: SetScore): boolean {
  const max = Math.max(set.a, set.b);
  const min = Math.min(set.a, set.b);
  if (max !== 8 && max !== 10) return false;
  return max - min >= 2;
}

function isValidTennisOrPadelSet(
  set: SetScore,
  isProSet: boolean,
  allowMatchTiebreak: boolean,
): boolean {
  if (isProSet) return isValidProSet(set);

  const { a, b } = set;
  const max = Math.max(a, b);
  const min = Math.min(a, b);
  if (max < 6) return false;
  if (max === 6 && min <= 4) return true; // 6-0..6-4
  if (max === 7 && (min === 5 || min === 6)) return true; // 7-5, 7-6 tiebreak
  // Optional "super tiebreak" decider (bestOf3MatchTiebreak's 10-point breaker).
  if (allowMatchTiebreak && max >= 10 && max - min >= 2) return true;
  return false;
}

function isValidPickleballGame(
  game: SetScore,
  pointsToWin: number,
  winBy2: boolean,
): boolean {
  const max = Math.max(game.a, game.b);
  const min = Math.min(game.a, game.b);
  if (max < pointsToWin) return false;
  return winBy2 ? max - min >= 2 : max - min >= 1;
}

/**
 * Validates a submitted score against the competition's scoringFormatConfig
 * (v2.3 §2.0) and returns who won — CLAUDE.md hard rule: never hardcode
 * "best of 3" anywhere, always read from this config.
 */
export function validateScore(
  sets: SetScore[],
  config: ScoringFormatConfig,
): ValidatedScore {
  if (sets.length === 0) throw new Error('At least one set/game is required');

  if (config.sport === 'tennis' || config.sport === 'padel') {
    const needed = setsToWin(config);
    const isProSet = config.sport === 'tennis' && config.preset === 'proSet';
    const allowMatchTiebreak =
      config.sport === 'tennis' && config.preset === 'bestOf3MatchTiebreak';
    let setsA = 0;
    let setsB = 0;
    for (const set of sets) {
      if (!isValidTennisOrPadelSet(set, isProSet, allowMatchTiebreak)) {
        throw new Error(`Invalid set score: ${set.a}-${set.b}`);
      }
      if (set.a > set.b) setsA++;
      else setsB++;
    }
    if (setsA !== needed && setsB !== needed) {
      throw new Error(`Match is not complete — need ${needed} sets to win`);
    }
    return {
      winner: setsA === needed ? 'a' : 'b',
      setsWonByA: setsA,
      setsWonByB: setsB,
    };
  }

  // pickleball — each entry in `sets` is one game to pointsToWin.
  const needed = setsToWin(config);
  let gamesA = 0;
  let gamesB = 0;
  for (const game of sets) {
    if (!isValidPickleballGame(game, config.pointsToWin, config.winBy2)) {
      throw new Error(`Invalid game score: ${game.a}-${game.b}`);
    }
    if (game.a > game.b) gamesA++;
    else gamesB++;
  }
  if (gamesA !== needed && gamesB !== needed) {
    throw new Error(`Match is not complete — need ${needed} games to win`);
  }
  return {
    winner: gamesA === needed ? 'a' : 'b',
    setsWonByA: gamesA,
    setsWonByB: gamesB,
  };
}
