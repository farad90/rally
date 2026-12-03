import {
  ResolvedScoringRules,
  ScoringFormatConfig,
  resolveScoringRules,
} from '../format-rules/scoring-format';

export interface SetScore {
  a: number;
  b: number;
  /**
   * The tiebreak game of a set that went to 7-6, in tiebreak points. The set
   * itself stays 7-6 (so games, winners and the game difference all count it
   * as a one-game win); screens show it as 6-6 (7-5).
   */
  tb?: { a: number; b: number };
}

function isValidTiebreak(set: SetScore): boolean {
  const tb = set.tb;
  if (!tb) return true;
  if (!Number.isInteger(tb.a) || !Number.isInteger(tb.b)) return false;
  if (tb.a < 0 || tb.b < 0) return false;
  // Only a 7-6 set has a tiebreak, and its winner is the tiebreak's winner.
  if (Math.max(set.a, set.b) !== 7 || Math.min(set.a, set.b) !== 6)
    return false;
  if (set.a > set.b !== tb.a > tb.b) return false;
  const max = Math.max(tb.a, tb.b);
  return max >= 7 && max - Math.min(tb.a, tb.b) >= 2;
}

export interface ValidatedScore {
  winner: 'a' | 'b';
  setsWonByA: number;
  setsWonByB: number;
}

function isValidProSetScore(set: SetScore): boolean {
  const max = Math.max(set.a, set.b);
  const min = Math.min(set.a, set.b);
  if (max !== 8 && max !== 10) return false;
  return max - min >= 2;
}

// Generic "sets" model — covers every sport whose ResolvedScoringRules.model
// is 'sets' (tennis and padel today; a future sport costs a data-table entry
// in scoring-format.ts, not a branch here).
function isValidSetScore(set: SetScore, rules: ResolvedScoringRules): boolean {
  if (rules.isProSet) return isValidProSetScore(set);

  const { a, b } = set;
  const max = Math.max(a, b);
  const min = Math.min(a, b);
  if (max < 6) return false;
  if (max === 6 && min <= 4) return true; // 6-0..6-4
  if (max === 7 && (min === 5 || min === 6)) return true; // 7-5, 7-6 tiebreak
  // Optional "super tiebreak" decider (bestOf3MatchTiebreak's 10-point breaker).
  if (rules.matchTiebreakDecider && max >= 10 && max - min >= 2) return true;
  return false;
}

// Generic "points" model — covers every sport whose ResolvedScoringRules.model
// is 'points' (pickleball today).
function isValidPointsGame(
  game: SetScore,
  rules: ResolvedScoringRules,
): boolean {
  const max = Math.max(game.a, game.b);
  const min = Math.min(game.a, game.b);
  if (max < rules.pointsToWin) return false;
  return rules.winBy2 ? max - min >= 2 : max - min >= 1;
}

/**
 * Validates a submitted score against the competition's scoringFormatConfig
 * (v2.3 §2.0) and returns who won — CLAUDE.md hard rule: never hardcode
 * "best of 3" anywhere, always read from this config. Dispatches on the
 * config's resolved `model` (sets vs points), never on `config.sport` —
 * see scoring-format.ts's resolveScoringRules() for where sport-specific
 * parameters actually get resolved.
 */
export function validateScore(
  sets: SetScore[],
  config: ScoringFormatConfig,
): ValidatedScore {
  if (sets.length === 0) throw new Error('At least one set/game is required');

  const rules = resolveScoringRules(config);
  const isValid = rules.model === 'sets' ? isValidSetScore : isValidPointsGame;
  const unitLabel = rules.model === 'sets' ? 'set' : 'game';

  let unitsA = 0;
  let unitsB = 0;
  for (const unit of sets) {
    if (!isValid(unit, rules)) {
      throw new Error(`Invalid ${unitLabel} score: ${unit.a}-${unit.b}`);
    }
    if (unit.tb && (rules.model !== 'sets' || !isValidTiebreak(unit))) {
      throw new Error(
        `Invalid tiebreak ${unit.tb.a}-${unit.tb.b} for ${unitLabel} ${unit.a}-${unit.b}`,
      );
    }
    if (unit.a > unit.b) unitsA++;
    else unitsB++;
  }
  if (unitsA !== rules.unitsToWin && unitsB !== rules.unitsToWin) {
    throw new Error(
      `Match is not complete — need ${rules.unitsToWin} ${unitLabel}s to win`,
    );
  }
  return {
    winner: unitsA === rules.unitsToWin ? 'a' : 'b',
    setsWonByA: unitsA,
    setsWonByB: unitsB,
  };
}
