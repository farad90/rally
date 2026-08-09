/**
 * Shared score-entry form — stage 8.9. Extracted out of
 * app/match/report-score.tsx's inline keypad (the ladder chat flow's
 * report-result screen, the one reference implementation this stage was
 * told to extract shared pieces from rather than rewrite) so the new
 * non-chat Fixtures-list reporting surface (app/competition/report-
 * result.tsx) can reuse the exact same UI instead of a second
 * implementation. `report-score.tsx` now renders this component with no
 * behavior change of its own.
 *
 * `scoringHint` is presentational only — a short label derived from the
 * competition's `scoringFormatConfig` (set-model vs. points-to-N) shown
 * above the keypad so the organizer/player has a clue what's expected.
 *
 * Item 16 — `scoringConfig` (optional, distinct from `scoringHint`) adds
 * REAL live client-side validation: as soon as both boxes of a set/game
 * are filled, that row is checked against the exact same rules
 * `api/src/competitions/engine/score-validation.ts`'s `validateScore`
 * enforces server-side (e.g. a tennis set needs a real 6+ margin-of-2 or
 * tiebreak finish — "6-5" or "9-9" can be typed on the keypad, since it's
 * plain digit buttons, but is flagged red immediately rather than only
 * failing after a round trip), and submission is blocked while any
 * completed row is invalid. This is intentionally a second, mirrored copy
 * of the same pure math (not a shared package — this repo's mobile app
 * and api/ are separate TypeScript projects with no cross-import), kept
 * deliberately tiny and side-effect-free so it's easy to keep in sync;
 * the backend check remains the sole source of truth and still runs
 * regardless — this is a UX improvement, not a trust boundary.
 */
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Feather } from '@expo/vector-icons';
import { Btn, useFonts2 } from './ui';
import { color, radius, space } from '@/theme/tokens';
import { ScoringFormatConfig } from '@/api/types';

type Side = 'you' | 'opp';
interface SetInput { you: string; opp: string; }

const DEFAULT_MAX_SETS = 5;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0'] as const;

type Trans = (key: string, opts?: Record<string, unknown>) => string;

// Sport-keyed data table, not an if/switch on `config.sport` — matches
// api/src/competitions/format-rules/scoring-format.ts's own
// RESOLVE_SCORING_RULES pattern (CLAUDE.md's "sport is configuration,
// never code" hard rule applies to consumers too, not just the one
// resolution point). Adding sport #4 costs one entry here, nothing else.
const SCORING_HINT_BUILDERS: {
  [S in ScoringFormatConfig['sport']]: (
    config: Extract<ScoringFormatConfig, { sport: S }>,
    t: Trans,
  ) => string;
} = {
  tennis: (config, t) =>
    config.preset === 'proSet'
      ? t('scoring_hint_pro_set')
      : config.preset === 'bestOf3MatchTiebreak'
        ? t('scoring_hint_best_of_3_mtb')
        : t('scoring_hint_best_of_3'),
  padel: (config, t) => (config.goldenPoint ? t('scoring_hint_golden_point') : t('scoring_hint_best_of_3')),
  pickleball: (config, t) => t('scoring_hint_points_to', { n: config.pointsToWin }),
};

/** Presentational-only label from the scoring preset — never used for
 *  validation (that stays server-side). */
export function scoringHintFor(config?: ScoringFormatConfig | null, t?: Trans): string | undefined {
  if (!config || !t) return undefined;
  const build = SCORING_HINT_BUILDERS[config.sport] as (config: ScoringFormatConfig, t: Trans) => string;
  return build(config, t);
}

// Item 16 — mirrors api/src/competitions/format-rules/scoring-format.ts's
// resolveScoringRules() + api/src/competitions/engine/score-validation.ts's
// isValidSetScore/isValidProSetScore/isValidPointsGame exactly, INCLUDING
// that file's own dispatch-on-resolved-rules pattern (never `config.sport`
// past this one resolution table — CLAUDE.md's "sport is configuration,
// never code" hard rule applies to consumers too, not just the resolution
// point; comparing `config.sport` directly against a literal sport name
// inside the validation functions themselves, as an earlier version of
// this file did, is exactly the violation that rule and its CI guard
// exist to catch). See this
// file's own header comment for why this is a deliberate, small, tracked
// duplication of the backend logic rather than a shared import.
type ScoringModel = 'sets' | 'points';
interface ResolvedScoringRules {
  model: ScoringModel;
  isProSet: boolean;
  matchTiebreakDecider: boolean;
  pointsToWin: number;
  winBy2: boolean;
}
const RESOLVE_SCORING_RULES: {
  [S in ScoringFormatConfig['sport']]: (
    config: Extract<ScoringFormatConfig, { sport: S }>,
  ) => ResolvedScoringRules;
} = {
  tennis: (config) => ({
    model: 'sets',
    isProSet: config.preset === 'proSet',
    matchTiebreakDecider: config.preset === 'bestOf3MatchTiebreak',
    pointsToWin: 0,
    winBy2: true,
  }),
  padel: () => ({ model: 'sets', isProSet: false, matchTiebreakDecider: false, pointsToWin: 0, winBy2: true }),
  pickleball: (config) => ({
    model: 'points',
    isProSet: false,
    matchTiebreakDecider: false,
    pointsToWin: config.pointsToWin,
    winBy2: config.winBy2,
  }),
};
function resolveScoringRules(config: ScoringFormatConfig): ResolvedScoringRules {
  // Same load-bearing-cast note as the backend's own resolveScoringRules —
  // indexing a mapped type by a union-typed key doesn't let tsc verify the
  // resulting function accepts the general union back.
  const resolve = RESOLVE_SCORING_RULES[config.sport] as (config: ScoringFormatConfig) => ResolvedScoringRules;
  return resolve(config);
}

function isValidProSetUnit(a: number, b: number): boolean {
  const max = Math.max(a, b);
  const min = Math.min(a, b);
  if (max !== 8 && max !== 10) return false;
  return max - min >= 2;
}

function isValidSetUnit(a: number, b: number, rules: ResolvedScoringRules): boolean {
  if (rules.isProSet) return isValidProSetUnit(a, b);
  const max = Math.max(a, b);
  const min = Math.min(a, b);
  if (max < 6) return false;
  if (max === 6 && min <= 4) return true;
  if (max === 7 && (min === 5 || min === 6)) return true;
  if (rules.matchTiebreakDecider && max >= 10 && max - min >= 2) return true;
  return false;
}

function isValidPointsUnit(a: number, b: number, rules: ResolvedScoringRules): boolean {
  const max = Math.max(a, b);
  const min = Math.min(a, b);
  if (max < rules.pointsToWin) return false;
  return rules.winBy2 ? max - min >= 2 : max - min >= 1;
}

/** Whether one already-filled set/game row is a legal result under
 *  `config` — undefined `config` means "no live check available", not
 *  "invalid" (report-score.tsx's ladder chat flow doesn't currently load
 *  a scoringFormatConfig into this screen; the backend still validates
 *  regardless either way). */
export function isValidScoreUnit(a: number, b: number, config?: ScoringFormatConfig | null): boolean {
  if (!config) return true;
  if (Number.isNaN(a) || Number.isNaN(b) || a === b) return false;
  const rules = resolveScoringRules(config);
  return rules.model === 'points' ? isValidPointsUnit(a, b, rules) : isValidSetUnit(a, b, rules);
}

export function ScoreEntryForm({
  youLabel,
  oppLabel,
  maxSets = DEFAULT_MAX_SETS,
  scoringHint,
  scoringConfig,
  submitLabel,
  onSubmit,
}: {
  youLabel: string;
  oppLabel: string;
  maxSets?: number;
  scoringHint?: string;
  /** Item 16 — when provided, enables real live validation per set row. */
  scoringConfig?: ScoringFormatConfig | null;
  submitLabel: string;
  onSubmit: (sets: { you: number; opp: number }[]) => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const [sets, setSets] = useState<SetInput[]>([{ you: '', opp: '' }]);
  const [active, setActive] = useState<{ i: number; side: Side }>({ i: 0, side: 'you' });

  const setValidity = sets.map((s) => {
    if (s.you === '' || s.opp === '') return true; // not yet complete — no error shown
    return isValidScoreUnit(parseInt(s.you, 10), parseInt(s.opp, 10), scoringConfig);
  });
  const hasInvalidSet = setValidity.includes(false);

  const onKey = (key: (typeof KEYS)[number]) => {
    setSets((prev) => prev.map((s, i) => {
      if (i !== active.i) return s;
      const cur = s[active.side];
      if (key === 'back') return { ...s, [active.side]: cur.slice(0, -1) };
      if (cur.length >= 2) return s;
      return { ...s, [active.side]: cur + key };
    }));
  };

  const addSet = () => {
    if (sets.length >= maxSets) return;
    setSets((prev) => [...prev, { you: '', opp: '' }]);
    setActive({ i: sets.length, side: 'you' });
  };

  const canSubmit = sets.some((s) => s.you !== '' && s.opp !== '') && !hasInvalidSet;

  const handleSubmit = () => {
    if (hasInvalidSet) return;
    const parsed = sets
      .filter((s) => s.you !== '' && s.opp !== '')
      .map((s) => ({ you: parseInt(s.you, 10), opp: parseInt(s.opp, 10) }));
    if (parsed.length === 0) return;
    onSubmit(parsed);
  };

  return (
    <View>
      <ScrollView contentContainerStyle={{ paddingBottom: space.md }}>
        <View style={se.header}>
          <Text style={[se.headerLabel, { fontFamily: f.bodyMed }]}>{youLabel}</Text>
          <Text style={[se.headerLabel, { fontFamily: f.bodyMed }]}>{oppLabel}</Text>
        </View>
        {scoringHint ? <Text style={se.hint}>{scoringHint}</Text> : null}
        {sets.map((set, i) => (
          <View key={i}>
            <View style={se.setRow}>
              <Pressable
                style={[se.scoreBox, active.i === i && active.side === 'you' && se.scoreBoxOn, !setValidity[i] && se.scoreBoxError]}
                onPress={() => setActive({ i, side: 'you' })}
              >
                <Text style={se.scoreText}>{set.you || '–'}</Text>
              </Pressable>
              <Text style={[se.setLabel, { fontFamily: f.bodyMed }]}>{t('set_no', { n: i + 1 })}</Text>
              <Pressable
                style={[se.scoreBox, active.i === i && active.side === 'opp' && se.scoreBoxOn, !setValidity[i] && se.scoreBoxError]}
                onPress={() => setActive({ i, side: 'opp' })}
              >
                <Text style={se.scoreText}>{set.opp || '–'}</Text>
              </Pressable>
            </View>
            {!setValidity[i] ? <Text style={se.setError}>{t('score_invalid_set')}</Text> : null}
          </View>
        ))}
        {sets.length < maxSets ? (
          <Pressable style={se.addSet} onPress={addSet}>
            <Feather name="plus" size={14} color={color.court} />
            <Text style={[se.addSetText, { fontFamily: f.bodyBold }]}>{t('add_set')}</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <View style={se.keypad}>
        {KEYS.map((k) => (
          <Pressable key={k} style={se.key} onPress={() => onKey(k)}>
            {k === 'back' ? (
              <Feather name="delete" size={18} color={color.ink} />
            ) : (
              <Text style={se.keyText}>{k}</Text>
            )}
          </Pressable>
        ))}
      </View>

      <Btn label={submitLabel} kind={canSubmit ? 'court' : 'ghost'} onPress={handleSubmit} />
    </View>
  );
}

const se = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.sm, marginBottom: space.sm },
  headerLabel: { fontSize: 12, color: color.ink2 },
  hint: { fontSize: 11, color: color.ink3, paddingHorizontal: space.sm, marginBottom: space.sm },
  setRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm },
  scoreBox: {
    width: 72, height: 52, borderRadius: radius.module, backgroundColor: color.card,
    borderWidth: 1.5, borderColor: color.line, alignItems: 'center', justifyContent: 'center',
  },
  scoreBoxOn: { borderColor: color.court, backgroundColor: color.courtSoft },
  scoreBoxError: { borderColor: color.loss },
  setError: { fontSize: 11, color: color.loss, textAlign: 'center', marginTop: -space.xs, marginBottom: space.sm },
  scoreText: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 22, color: color.ink, writingDirection: 'ltr' },
  setLabel: { fontSize: 11.5, color: color.ink3, textTransform: 'uppercase' },
  addSet: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: space.sm },
  addSetText: { fontSize: 13, color: color.court },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.md },
  key: {
    width: '31%', height: 48, borderRadius: radius.btn, backgroundColor: color.card,
    borderWidth: 1, borderColor: color.line, alignItems: 'center', justifyContent: 'center',
  },
  keyText: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 18, color: color.ink },
});
