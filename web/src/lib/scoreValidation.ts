/**
 * Client-side mirror of api/src/competitions/engine/score-validation.ts +
 * format-rules/scoring-format.ts — same rules, same dispatch-on-resolved-
 * model (never on sport, per CLAUDE.md's "sport is config, not code" rule),
 * but returns structured Persian-language results instead of throwing, so
 * the report-result form can validate live and show a specific, useful
 * message instead of relying on the backend's 400 alone. The backend is
 * still the source of truth (see results.service.ts's own
 * validateScoreOrThrow) — this exists purely for instant UX feedback and
 * must stay behaviorally identical to it, not stricter or looser.
 */

export interface SetScore {
  a: number;
  b: number;
}

// Local, dependency-free Persian-digit formatter — every numeral in this
// app renders via fa-IR digits (src/components/ui.tsx's fmtNum), but this
// lib module deliberately has no import from components/ so it stays a
// plain, framework-free mirror of the backend's own engine file.
function fa(n: number): string {
  return new Intl.NumberFormat('fa-IR').format(n);
}

export type ScoringModel = 'sets' | 'points';

export interface ResolvedScoringRules {
  model: ScoringModel;
  unitsToWin: number;
  isProSet: boolean;
  matchTiebreakDecider: boolean;
  pointsToWin: number;
  winBy2: boolean;
}

export function resolveScoringRules(sportId: string, config: Record<string, unknown> | undefined): ResolvedScoringRules {
  if (sportId === 'pickleball') {
    const pointsToWin = typeof config?.pointsToWin === 'number' ? config.pointsToWin : 11;
    const gamesToWin = typeof config?.gamesToWin === 'number' ? config.gamesToWin : 2;
    const winBy2 = config?.winBy2 !== false;
    return { model: 'points', unitsToWin: gamesToWin, isProSet: false, matchTiebreakDecider: false, pointsToWin, winBy2 };
  }
  // tennis + padel both use the "sets" model. padel has no preset concept
  // (always best-of-3, no pro-set/match-tiebreak variant) — only tennis's
  // config carries `preset`.
  const preset = sportId === 'tennis' && typeof config?.preset === 'string' ? config.preset : undefined;
  return {
    model: 'sets',
    unitsToWin: preset === 'proSet' ? 1 : 2,
    isProSet: preset === 'proSet',
    matchTiebreakDecider: preset === 'bestOf3MatchTiebreak',
    pointsToWin: 0,
    winBy2: true,
  };
}

function isValidProSetScore(set: SetScore): boolean {
  const max = Math.max(set.a, set.b);
  const min = Math.min(set.a, set.b);
  if (max !== 8 && max !== 10) return false;
  return max - min >= 2;
}

function isValidSetScore(set: SetScore, rules: ResolvedScoringRules): boolean {
  if (rules.isProSet) return isValidProSetScore(set);
  const { a, b } = set;
  const max = Math.max(a, b);
  const min = Math.min(a, b);
  if (max < 6) return false;
  if (max === 6 && min <= 4) return true;
  if (max === 7 && (min === 5 || min === 6)) return true;
  if (rules.matchTiebreakDecider && max >= 10 && max - min >= 2) return true;
  return false;
}

function isValidPointsGame(game: SetScore, rules: ResolvedScoringRules): boolean {
  const max = Math.max(game.a, game.b);
  const min = Math.min(game.a, game.b);
  if (max < rules.pointsToWin) return false;
  return rules.winBy2 ? max - min >= 2 : max - min >= 1;
}

/** Every specific way a single set/game can be invalid, so the form can
 * point at exactly what's wrong rather than a generic "invalid score". */
export function describeInvalidUnit(set: SetScore, rules: ResolvedScoringRules): string | null {
  const unit = rules.model === 'sets' ? 'ست' : 'گیم';
  if (rules.model === 'points') {
    if (isValidPointsGame(set, rules)) return null;
    const max = Math.max(set.a, set.b);
    if (max < rules.pointsToWin) return `این ${unit} کامل نشده — برنده باید حداقل ${fa(rules.pointsToWin)} امتیاز بگیره`;
    return rules.winBy2
      ? `این ${unit} با اختلاف حداقل ۲ امتیاز باید تموم بشه`
      : `امتیاز ${unit} نامعتبره`;
  }
  if (isValidSetScore(set, rules)) return null;
  const max = Math.max(set.a, set.b);
  const min = Math.min(set.a, set.b);
  if (rules.isProSet) {
    return 'امتیاز پروست باید ۸-X (با اختلاف حداقل ۲) یا در تای‌بریک ۱۰-X باشه';
  }
  if (max < 6) return `این ${unit} کامل نشده — برنده باید حداقل ۶ گیم ببره`;
  if (max === 6 && min >= 5) return 'با نتیجه ۶-۵ ست تموم نمی‌شه — یا ۷-۵ می‌شه یا تای‌بریک (۷-۶)';
  if (max === 7 && min < 5) return 'امتیاز ۷ گیم فقط با ۷-۵ یا ۷-۶ (تای‌بریک) معتبره';
  if (max > 7 && !rules.matchTiebreakDecider) return `امتیاز ${fa(max)}-${fa(min)} برای این ست معتبر نیست`;
  if (max > 7 && rules.matchTiebreakDecider && max < 10) return 'بعد از ۷-۶ فقط تای‌بریک تعیین‌کننده (حداقل تا ۱۰ امتیاز) معتبره';
  if (max > 7 && rules.matchTiebreakDecider && max - min < 2) return 'تای‌بریک تعیین‌کننده باید با اختلاف حداقل ۲ امتیاز تموم بشه';
  return `امتیاز ${unit} نامعتبره`;
}

export interface ScoreValidationResult {
  valid: boolean;
  error?: string;
  winner?: 'you' | 'opp';
}

/**
 * Validates a full reporter-relative score ({you, opp} per set/game) and
 * reports who won from the REPORTER's own perspective — mirrors
 * validateScore()'s a/b-relative result, just relabeled since the report
 * form only ever deals in you/opp, never entryA/entryB.
 */
export function validateReporterScore(
  units: SetScore[],
  sportId: string,
  config: Record<string, unknown> | undefined,
): ScoreValidationResult {
  if (units.length === 0) {
    return { valid: false, error: 'حداقل یک ست وارد کن' };
  }
  const rules = resolveScoringRules(sportId, config);
  const unitLabel = rules.model === 'sets' ? 'ست' : 'گیم';
  const isValid = rules.model === 'sets' ? isValidSetScore : isValidPointsGame;

  let unitsA = 0; // "you"
  let unitsB = 0; // "opp"
  for (let i = 0; i < units.length; i++) {
    const unit = units[i];
    if (!isValid(unit, rules)) {
      const detail = describeInvalidUnit(unit, rules);
      return {
        valid: false,
        error: `${unitLabel} ${fa(i + 1)} (${fa(unit.a)}-${fa(unit.b)}): ${detail ?? 'امتیاز نامعتبره'}`,
      };
    }
    if (unit.a > unit.b) unitsA++;
    else unitsB++;
  }
  if (unitsA !== rules.unitsToWin && unitsB !== rules.unitsToWin) {
    return {
      valid: false,
      error: `بازی هنوز تموم نشده — برنده باید ${fa(rules.unitsToWin)} ${unitLabel} ببره (فعلاً ${fa(unitsA)}-${fa(unitsB)})`,
    };
  }
  return { valid: true, winner: unitsA === rules.unitsToWin ? 'you' : 'opp' };
}
