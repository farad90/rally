/**
 * Rally competition-creation rule forms — Stage 8.7. One domain file for
 * the whole family: shared field primitives, per-format default-value
 * mirrors (must stay in sync with `api/src/competitions/format-rules/*`,
 * called out per function below), and one form component per family
 * (v2.4 §§2-7). Every form is preset-first (CLAUDE.md/v2.3 §2.7): it
 * receives the resolved default object already merged with whatever the
 * organizer changed, and calls `onChange(patch)` with only the deltas —
 * the wizard (app/competition/new.tsx) tracks the rest.
 *
 * Field/value labels reuse `charter_field_*`/`charter_val_*` i18n keys
 * wherever the charter document (charter.tsx) already renders that exact
 * field — same terminology in the creation form and the generated
 * charter, one source of truth for the label instead of a parallel set.
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Chip, TextField, Toggle, useFonts2 } from '@/components/ui';
import { color, space } from '@/theme/tokens';
import { SportId } from '@/api/types';

/* ------------------------------------------------------------------ */
/* Shared field primitives                                             */
/* ------------------------------------------------------------------ */
export function RulesSection({ title, children }: { title: string; children: React.ReactNode }) {
  const f = useFonts2();
  return (
    <View style={fs.section}>
      <Text style={[fs.sectionTitle, { fontFamily: f.bodyBold }]}>{title}</Text>
      {children}
    </View>
  );
}

export function SelectRow<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  const f = useFonts2();
  return (
    <View style={fs.row}>
      <Text style={[fs.rowLabel, { fontFamily: f.bodyMed }]}>{label}</Text>
      <View style={fs.chipsWrap}>
        {options.map((opt) => (
          <Chip key={opt.value} label={opt.label} active={value === opt.value} onPress={() => onChange(opt.value)} />
        ))}
      </View>
    </View>
  );
}

export function MultiSelectRow<T extends string>({ label, value, options, onChange }: {
  label: string; value: T[]; options: { value: T; label: string }[]; onChange: (v: T[]) => void;
}) {
  const f = useFonts2();
  const toggle = (v: T) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return (
    <View style={fs.row}>
      <Text style={[fs.rowLabel, { fontFamily: f.bodyMed }]}>{label}</Text>
      <View style={fs.chipsWrap}>
        {options.map((opt) => (
          <Chip key={opt.value} label={opt.label} active={value.includes(opt.value)} onPress={() => toggle(opt.value)} />
        ))}
      </View>
    </View>
  );
}

export function NumberRow({ label, value, onChange, hint }: {
  label: string; value: number; onChange: (v: number) => void; hint?: string;
}) {
  const f = useFonts2();
  const [text, setText] = useState(String(value));
  // Resync when `value` changes from outside a direct edit here — e.g. a
  // sibling rubber row removed above this one, shifting which array index
  // (and thus which value) this instance renders, or a sport/variant
  // switch recomputing defaults. Without this the input keeps showing
  // stale text from whatever value it had at mount.
  useEffect(() => {
    // Skip while the field is mid-edit (empty, or already matches the
    // value this same edit just produced) so clearing the field to type a
    // fresh number doesn't get snapped back to "0" on every keystroke.
    if (text !== '' && Number(text) === value) return;
    setText(String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <View style={fs.row}>
      <Text style={[fs.rowLabel, { fontFamily: f.bodyMed }]}>{label}</Text>
      <TextField
        value={text}
        onChangeText={(t) => {
          setText(t.replace(/[^0-9]/g, ''));
          const n = Number(t.replace(/[^0-9]/g, ''));
          if (!Number.isNaN(n)) onChange(n);
        }}
        keyboardType="number-pad"
      />
      {hint ? <Text style={[fs.rowHint, { fontFamily: f.body }]}>{hint}</Text> : null}
    </View>
  );
}

export function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const f = useFonts2();
  return (
    <View style={[fs.row, fs.toggleRow]}>
      <Text style={[fs.rowLabel, { fontFamily: f.bodyMed, flex: 1 }]}>{label}</Text>
      <Toggle value={value} onChange={onChange} label={label} />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Scoring format — v2.4 §1, shared across every format. Sport-keyed    */
/* data table (never an if/switch on sport identity), mirrors           */
/* api/src/competitions/format-rules/scoring-format.ts's                */
/* DEFAULT_SCORING_FORMAT exactly.                                      */
/* ------------------------------------------------------------------ */
export function defaultScoringDisplay(sportId: SportId): Record<string, unknown> {
  const table: Record<SportId, () => Record<string, unknown>> = {
    tennis: () => ({ sport: 'tennis', preset: 'bestOf3MatchTiebreak', noAd: false }),
    padel: () => ({ sport: 'padel', goldenPoint: true }),
    pickleball: () => ({ sport: 'pickleball', pointsToWin: 11, winBy2: true, gamesToWin: 2 }),
  };
  return table[sportId]();
}

export function ScoringFormatSection({ sportId, value, onChange }: {
  sportId: SportId; value: Record<string, unknown>; onChange: (patch: Record<string, unknown>) => void;
}) {
  const { t } = useTranslation();
  if (sportId === 'tennis') {
    return (
      <RulesSection title={t('rules_section_shared')}>
        <SelectRow
          label={t('charter_field_scoring_preset')}
          value={(value.preset as string) ?? 'bestOf3MatchTiebreak'}
          options={[
            { value: 'standardBestOf3', label: t('charter_val_tennis_preset_standardBestOf3') },
            { value: 'bestOf3MatchTiebreak', label: t('charter_val_tennis_preset_bestOf3MatchTiebreak') },
            { value: 'proSet', label: t('charter_val_tennis_preset_proSet') },
          ]}
          onChange={(preset) => onChange({ preset })}
        />
        <ToggleRow label={t('charter_field_no_ad')} value={!!value.noAd} onChange={(noAd) => onChange({ noAd })} />
      </RulesSection>
    );
  }
  if (sportId === 'padel') {
    return (
      <RulesSection title={t('rules_section_shared')}>
        <ToggleRow label={t('charter_field_golden_point')} value={value.goldenPoint !== false} onChange={(goldenPoint) => onChange({ goldenPoint })} />
      </RulesSection>
    );
  }
  return (
    <RulesSection title={t('rules_section_shared')}>
      <SelectRow
        label={t('charter_field_points_to_win')}
        value={String((value.pointsToWin as number) ?? 11)}
        options={['11', '15', '21'].map((v) => ({ value: v, label: v }))}
        onChange={(v) => onChange({ pointsToWin: Number(v) })}
      />
      <ToggleRow label={t('charter_field_win_by_2')} value={value.winBy2 !== false} onChange={(winBy2) => onChange({ winBy2 })} />
      <SelectRow
        label={t('charter_field_games_to_win')}
        value={String((value.gamesToWin as number) ?? 2)}
        options={['1', '2', '3'].map((v) => ({ value: v, label: v }))}
        onChange={(v) => onChange({ gamesToWin: Number(v) })}
      />
    </RulesSection>
  );
}

/** Shared walkover/reporting fields (v2.4 §1) — every organizer-scheduled family (bracket/pool/league/box/team). */
function WalkoverFields({ value, onChange }: { value: Record<string, unknown>; onChange: (patch: Record<string, unknown>) => void }) {
  const { t } = useTranslation();
  return (
    <>
      <SelectRow
        label={t('charter_field_walkover_policy')}
        value={(value.walkoverPolicy as string) ?? 'opponentAdvances'}
        options={[
          { value: 'opponentAdvances', label: t('charter_val_walkover_opponentAdvances') },
          { value: 'organizerReview', label: t('charter_val_walkover_organizerReview') },
        ]}
        onChange={(walkoverPolicy) => onChange({ walkoverPolicy })}
      />
      <NumberRow
        label={t('charter_field_result_reporting_window')}
        value={(value.resultReportingWindowHours as number) ?? 48}
        onChange={(resultReportingWindowHours) => onChange({ resultReportingWindowHours })}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Ladder — v2.3 §2. Includes the Challenge Series variant (v2.4 §6):   */
/* same rules, resultUpdateMode's position-swap replaced by cumulative  */
/* pointsPerWin/Loss.                                                   */
/* ------------------------------------------------------------------ */
export function defaultLadderDisplay(variant: 'standard' | 'challengeSeries' = 'standard'): Record<string, unknown> {
  return {
    variant,
    ...(variant === 'challengeSeries' ? { pointsPerWin: 3, pointsPerLoss: 0 } : {}),
    gender: 'mixed',
    entryType: 'singles',
    capacity: 32,
    initialSeeding: 'randomDraw',
    lateJoinPolicy: 'appendToBottom',
    challengeResponseWindowHours: 24,
    challengeReachUp: 3,
    challengeReachDown: 0,
    leaveDaysPerCycle: 14,
    leavePlayersCountTowardReach: false,
    maxRematchesPerPairPerCycle: 2,
    allowConsecutiveRematches: false,
    maxConcurrentChallengesPerPlayer: 1,
    winnerCooldownHours: 0,
    loserCooldownHours: 48,
    resultUpdateMode: 'cascade',
    matchDeadlineDaysAfterAccept: 10,
    resultReportingWindowHours: 48,
    noShowPolicy: 'organizerReview',
    declinePenalty: 'cooldownPenalty',
    maxDeclinesBeforePenalty: 3,
    endOfCycleFormat: 'pureLadder',
  };
}

export function LadderRulesForm({ value, onChange }: { value: Record<string, unknown>; onChange: (patch: Record<string, unknown>) => void }) {
  const { t } = useTranslation();
  const isChallengeSeries = value.variant === 'challengeSeries';
  return (
    <>
      <RulesSection title={t('rules_group_basics')}>
        <SelectRow label={t('charter_field_gender')} value={(value.gender as string) ?? 'mixed'}
          options={[
            { value: 'mixed', label: t('charter_val_gender_mixed') },
            { value: 'men', label: t('charter_val_gender_men') },
            { value: 'women', label: t('charter_val_gender_women') },
          ]} onChange={(gender) => onChange({ gender })} />
        <SelectRow label={t('charter_field_entry_type')} value={(value.entryType as string) ?? 'singles'}
          options={[
            { value: 'singles', label: t('charter_val_entry_type_singles') },
            { value: 'doubles', label: t('charter_val_entry_type_doubles') },
          ]} onChange={(entryType) => onChange({ entryType })} />
        <NumberRow label={t('charter_field_capacity')} value={(value.capacity as number) ?? 32} onChange={(capacity) => onChange({ capacity })} />
        <SelectRow label={t('charter_field_initial_seeding')} value={(value.initialSeeding as string) ?? 'randomDraw'}
          options={[
            { value: 'randomDraw', label: t('charter_val_seeding_randomDraw') },
            { value: 'registrationOrder', label: t('charter_val_seeding_registrationOrder') },
            { value: 'organizerManualSeed', label: t('charter_val_seeding_organizerManualSeed') },
            { value: 'ratingBased', label: t('charter_val_seeding_ratingBased') },
          ]} onChange={(initialSeeding) => onChange({ initialSeeding })} />
        <SelectRow label={t('charter_field_late_join_policy')} value={(value.lateJoinPolicy as string) ?? 'appendToBottom'}
          options={[
            { value: 'appendToBottom', label: t('charter_val_late_join_appendToBottom') },
            { value: 'insertByRating', label: t('charter_val_late_join_insertByRating') },
          ]} onChange={(lateJoinPolicy) => onChange({ lateJoinPolicy })} />
      </RulesSection>

      <RulesSection title={t('rules_group_challenges')}>
        <NumberRow label={t('charter_field_challenge_response_window')} value={(value.challengeResponseWindowHours as number) ?? 24} onChange={(challengeResponseWindowHours) => onChange({ challengeResponseWindowHours })} />
        <NumberRow label={t('charter_field_challenge_reach_up')} value={(value.challengeReachUp as number) ?? 3} onChange={(challengeReachUp) => onChange({ challengeReachUp })} />
        <NumberRow label={t('charter_field_challenge_reach_down')} value={(value.challengeReachDown as number) ?? 0} onChange={(challengeReachDown) => onChange({ challengeReachDown })} />
        <NumberRow label={t('charter_field_leave_days_per_cycle')} value={(value.leaveDaysPerCycle as number) ?? 14} onChange={(leaveDaysPerCycle) => onChange({ leaveDaysPerCycle })} />
        <ToggleRow label={t('charter_field_leave_counts_toward_reach')} value={!!value.leavePlayersCountTowardReach} onChange={(leavePlayersCountTowardReach) => onChange({ leavePlayersCountTowardReach })} />
        <NumberRow label={t('charter_field_max_rematches_per_cycle')} value={(value.maxRematchesPerPairPerCycle as number) ?? 2} onChange={(maxRematchesPerPairPerCycle) => onChange({ maxRematchesPerPairPerCycle })} />
        <ToggleRow label={t('charter_field_allow_consecutive_rematches')} value={!!value.allowConsecutiveRematches} onChange={(allowConsecutiveRematches) => onChange({ allowConsecutiveRematches })} />
        <NumberRow label={t('charter_field_max_concurrent_challenges')} value={(value.maxConcurrentChallengesPerPlayer as number) ?? 1} onChange={(maxConcurrentChallengesPerPlayer) => onChange({ maxConcurrentChallengesPerPlayer })} />
        <NumberRow label={t('charter_field_winner_cooldown')} value={(value.winnerCooldownHours as number) ?? 0} onChange={(winnerCooldownHours) => onChange({ winnerCooldownHours })} />
        <NumberRow label={t('charter_field_loser_cooldown')} value={(value.loserCooldownHours as number) ?? 48} onChange={(loserCooldownHours) => onChange({ loserCooldownHours })} />
        {isChallengeSeries ? (
          <>
            <NumberRow label={t('charter_field_points_per_win')} value={(value.pointsPerWin as number) ?? 3} onChange={(pointsPerWin) => onChange({ pointsPerWin })} />
            <NumberRow label={t('charter_field_points_per_loss')} value={(value.pointsPerLoss as number) ?? 0} onChange={(pointsPerLoss) => onChange({ pointsPerLoss })} />
          </>
        ) : (
          <SelectRow label={t('charter_field_result_update_mode')} value={(value.resultUpdateMode as string) ?? 'cascade'}
            options={[
              { value: 'swap', label: t('charter_val_result_update_swap') },
              { value: 'cascade', label: t('charter_val_result_update_cascade') },
            ]} onChange={(resultUpdateMode) => onChange({ resultUpdateMode })} />
        )}
      </RulesSection>

      <RulesSection title={t('rules_group_results')}>
        <NumberRow label={t('charter_field_match_deadline_after_accept')} value={(value.matchDeadlineDaysAfterAccept as number) ?? 10} onChange={(matchDeadlineDaysAfterAccept) => onChange({ matchDeadlineDaysAfterAccept })} />
        <NumberRow label={t('charter_field_result_reporting_window')} value={(value.resultReportingWindowHours as number) ?? 48} onChange={(resultReportingWindowHours) => onChange({ resultReportingWindowHours })} />
        <SelectRow label={t('charter_field_noshow_policy')} value={(value.noShowPolicy as string) ?? 'organizerReview'}
          options={[
            { value: 'forfeitToChallenger', label: t('charter_val_noshow_forfeitToChallenger') },
            { value: 'voidChallenge', label: t('charter_val_noshow_voidChallenge') },
            { value: 'organizerReview', label: t('charter_val_noshow_organizerReview') },
          ]} onChange={(noShowPolicy) => onChange({ noShowPolicy })} />
        <SelectRow label={t('charter_field_decline_penalty')} value={(value.declinePenalty as string) ?? 'cooldownPenalty'}
          options={[
            { value: 'none', label: t('charter_val_decline_none') },
            { value: 'cooldownPenalty', label: t('charter_val_decline_cooldownPenalty') },
            { value: 'rankingBlock', label: t('charter_val_decline_rankingBlock') },
          ]} onChange={(declinePenalty) => onChange({ declinePenalty })} />
        <NumberRow label={t('charter_field_max_declines_before_penalty')} value={(value.maxDeclinesBeforePenalty as number) ?? 3} onChange={(maxDeclinesBeforePenalty) => onChange({ maxDeclinesBeforePenalty })} />
      </RulesSection>

      {!isChallengeSeries ? (
        <RulesSection title={t('rules_group_end_of_cycle')}>
          <SelectRow label={t('charter_field_end_of_cycle_format')} value={(value.endOfCycleFormat as string) ?? 'pureLadder'}
            options={[
              { value: 'pureLadder', label: t('charter_val_end_of_cycle_pureLadder') },
              { value: 'topNKnockout', label: t('charter_val_end_of_cycle_topNKnockout') },
            ]} onChange={(endOfCycleFormat) => onChange({ endOfCycleFormat })} />
          {value.endOfCycleFormat === 'topNKnockout' ? (
            <NumberRow label={t('charter_field_topn_knockout_size')} value={(value.topNKnockoutSize as number) ?? 8} onChange={(topNKnockoutSize) => onChange({ topNKnockoutSize })} />
          ) : null}
        </RulesSection>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Bracket family — v2.4 §2. ONE form, one shared base, one variant-    */
/* specific field switched by `variant`. Five tiles, one component.    */
/* ------------------------------------------------------------------ */
export type BracketVariant = 'single' | 'double' | 'compass' | 'consolation' | 'feedIn';

export function defaultBracketDisplay(variant: BracketVariant = 'single'): Record<string, unknown> {
  const base: Record<string, unknown> = {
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
  if (variant === 'compass') return { ...base, compassDirections: ['East', 'West'] };
  if (variant === 'consolation') return { ...base, consolationEntryRounds: [1] };
  if (variant === 'feedIn') return { ...base, feedInRounds: [1, 2] };
  return base;
}

export function BracketRulesForm({ value, onChange }: { value: Record<string, unknown>; onChange: (patch: Record<string, unknown>) => void }) {
  const { t } = useTranslation();
  const variant = (value.variant as BracketVariant) ?? 'single';
  return (
    <>
      <RulesSection title={t('charter_section_seeding')}>
        <NumberRow label={t('charter_field_draw_size')} value={(value.drawSize as number) ?? 8} onChange={(drawSize) => onChange({ drawSize })} />
        <SelectRow label={t('charter_field_bye_policy')} value={(value.byePolicy as string) ?? 'topSeedsFirst'}
          options={[
            { value: 'topSeedsFirst', label: t('charter_val_bye_policy_topSeedsFirst') },
            { value: 'random', label: t('charter_val_bye_policy_random') },
          ]} onChange={(byePolicy) => onChange({ byePolicy })} />
        <SelectRow label={t('charter_field_seeding_method')} value={(value.seedingMethod as string) ?? 'protectedSeeding'}
          options={[
            { value: 'randomDraw', label: t('charter_val_seeding_randomDraw') },
            { value: 'ratingBased', label: t('charter_val_seeding_ratingBased') },
            { value: 'organizerManualSeed', label: t('charter_val_seeding_organizerManualSeed') },
            { value: 'protectedSeeding', label: t('charter_val_seeding_method_protectedSeeding') },
          ]} onChange={(seedingMethod) => onChange({ seedingMethod })} />
        <NumberRow label={t('charter_field_protected_seeds')} value={(value.numberOfProtectedSeeds as number) ?? 4} onChange={(numberOfProtectedSeeds) => onChange({ numberOfProtectedSeeds })} />
      </RulesSection>

      <RulesSection title={t('charter_section_format')}>
        <ToggleRow label={t('charter_field_consolation_match')} value={!!value.consolationMatch} onChange={(consolationMatch) => onChange({ consolationMatch })} />
        <NumberRow label={t('charter_field_match_deadline_per_round')} value={(value.matchDeadlinePerRoundDays as number) ?? 3} onChange={(matchDeadlinePerRoundDays) => onChange({ matchDeadlinePerRoundDays })} />
        <WalkoverFields value={value} onChange={onChange} />
      </RulesSection>

      {variant === 'double' ? (
        <RulesSection title={t('charter_section_variant_details')}>
          <ToggleRow label={t('charter_field_bracket_reset_on_final')} value={!!value.bracketResetOnFinal} onChange={(bracketResetOnFinal) => onChange({ bracketResetOnFinal })} />
        </RulesSection>
      ) : null}
      {variant === 'compass' ? (
        <RulesSection title={t('charter_section_variant_details')}>
          <MultiSelectRow label={t('charter_field_compass_directions')} value={(value.compassDirections as string[]) ?? ['East', 'West']}
            options={[
              { value: 'East', label: t('charter_val_compass_East') },
              { value: 'West', label: t('charter_val_compass_West') },
              { value: 'North', label: t('charter_val_compass_North') },
              { value: 'South', label: t('charter_val_compass_South') },
            ]} onChange={(compassDirections) => onChange({ compassDirections })} />
        </RulesSection>
      ) : null}
      {variant === 'consolation' ? (
        <RulesSection title={t('charter_section_variant_details')}>
          <NumberRow label={t('charter_field_consolation_entry_rounds')} value={((value.consolationEntryRounds as number[]) ?? [1])[0] ?? 1}
            onChange={(n) => onChange({ consolationEntryRounds: [n] })} />
        </RulesSection>
      ) : null}
      {variant === 'feedIn' ? (
        <RulesSection title={t('charter_section_variant_details')}>
          <NumberRow label={t('charter_field_feed_in_rounds')} value={((value.feedInRounds as number[]) ?? [1, 2]).length}
            onChange={(n) => onChange({ feedInRounds: Array.from({ length: Math.max(1, n) }, (_, i) => i + 1) })} />
        </RulesSection>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Pool family — v2.4 §3. Round Robin base; Group+Knockout adds group   */
/* fields + the bracket base; Swiss adds rounds + Buchholz (fixed,      */
/* engine stub — noted, not a picker).                                 */
/* ------------------------------------------------------------------ */
export type PoolVariant = 'roundRobin' | 'groupKnockout' | 'swiss';

export function defaultPoolDisplay(variant: PoolVariant = 'roundRobin'): Record<string, unknown> {
  const base: Record<string, unknown> = {
    variant,
    legs: 'single',
    pointsPerWin: 1,
    pointsPerLoss: 0,
    tiebreakerOrder: ['headToHead', 'setRatio', 'gameRatio', 'random'],
    walkoverPolicy: 'opponentAdvances',
    resultReportingWindowHours: 48,
  };
  if (variant === 'groupKnockout') return { ...base, numberOfGroups: undefined, advancingPerGroup: 2, crossGroupSeeding: 'avoidSameGroupEarly' };
  if (variant === 'swiss') return { ...base, tiebreakerOrder: ['buchholz', 'headToHead', 'random'], numberOfRounds: undefined, byeHandling: 'lowestUnpairedRanked' };
  return base;
}

export function PoolRulesForm({ value, onChange }: { value: Record<string, unknown>; onChange: (patch: Record<string, unknown>) => void }) {
  const { t } = useTranslation();
  const variant = (value.variant as PoolVariant) ?? 'roundRobin';
  return (
    <>
      <RulesSection title={t('charter_section_format')}>
        <SelectRow label={t('charter_field_legs')} value={(value.legs as string) ?? 'single'}
          options={[
            { value: 'single', label: t('charter_val_legs_single') },
            { value: 'double', label: t('charter_val_legs_double') },
          ]} onChange={(legs) => onChange({ legs })} />
        <NumberRow label={t('charter_field_points_per_win')} value={(value.pointsPerWin as number) ?? 1} onChange={(pointsPerWin) => onChange({ pointsPerWin })} />
        <NumberRow label={t('charter_field_points_per_loss')} value={(value.pointsPerLoss as number) ?? 0} onChange={(pointsPerLoss) => onChange({ pointsPerLoss })} />
        {variant !== 'swiss' ? (
          <MultiSelectRow label={t('charter_field_tiebreaker_order')} value={(value.tiebreakerOrder as string[]) ?? ['headToHead', 'setRatio', 'gameRatio', 'random']}
            options={[
              { value: 'headToHead', label: t('charter_val_tiebreaker_headToHead') },
              { value: 'setRatio', label: t('charter_val_tiebreaker_setRatio') },
              { value: 'gameRatio', label: t('charter_val_tiebreaker_gameRatio') },
              { value: 'random', label: t('charter_val_tiebreaker_random') },
            ]} onChange={(tiebreakerOrder) => onChange({ tiebreakerOrder })} />
        ) : null}
        <WalkoverFields value={value} onChange={onChange} />
      </RulesSection>

      {variant === 'groupKnockout' ? (
        <RulesSection title={t('charter_section_groups')}>
          <NumberRow label={t('charter_field_number_of_groups')} value={(value.numberOfGroups as number) ?? 4} onChange={(numberOfGroups) => onChange({ numberOfGroups })} />
          <NumberRow label={t('charter_field_advancing_per_group')} value={(value.advancingPerGroup as number) ?? 2} onChange={(advancingPerGroup) => onChange({ advancingPerGroup })} />
          <SelectRow label={t('charter_field_cross_group_seeding')} value={(value.crossGroupSeeding as string) ?? 'avoidSameGroupEarly'}
            options={[
              { value: 'avoidSameGroupEarly', label: t('charter_val_cross_group_avoidSameGroupEarly') },
              { value: 'straightSeeded', label: t('charter_val_cross_group_straightSeeded') },
            ]} onChange={(crossGroupSeeding) => onChange({ crossGroupSeeding })} />
        </RulesSection>
      ) : null}

      {variant === 'swiss' ? (
        <RulesSection title={t('charter_section_swiss')}>
          <NumberRow label={t('charter_field_number_of_rounds')} value={(value.numberOfRounds as number) ?? 4} onChange={(numberOfRounds) => onChange({ numberOfRounds })} />
          <SelectRow label={t('charter_field_bye_handling')} value={(value.byeHandling as string) ?? 'lowestUnpairedRanked'}
            options={[
              { value: 'lowestUnpairedRanked', label: t('charter_val_bye_handling_lowestUnpairedRanked') },
              { value: 'random', label: t('charter_val_bye_handling_random') },
            ]} onChange={(byeHandling) => onChange({ byeHandling })} />
          <Text style={fs.note}>{t('swiss_buchholz_note')}</Text>
        </RulesSection>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* League — v2.4 §4.1                                                   */
/* ------------------------------------------------------------------ */
export function defaultLeagueDisplay(): Record<string, unknown> {
  const start = new Date();
  const end = new Date();
  end.setDate(end.getDate() + 70);
  return {
    legs: 'single', pointsPerWin: 1, pointsPerLoss: 0,
    tiebreakerOrder: ['headToHead', 'setRatio', 'gameRatio', 'random'],
    walkoverPolicy: 'opponentAdvances', resultReportingWindowHours: 48,
    seasonStartDate: start.toISOString().slice(0, 10),
    seasonEndDate: end.toISOString().slice(0, 10),
    matchdaysPerWeek: 1, autoGenerateSchedule: true,
  };
}

export function LeagueRulesForm({ value, onChange }: { value: Record<string, unknown>; onChange: (patch: Record<string, unknown>) => void }) {
  const { t } = useTranslation();
  return (
    <>
      <RulesSection title={t('charter_section_format')}>
        <SelectRow label={t('charter_field_legs')} value={(value.legs as string) ?? 'single'}
          options={[
            { value: 'single', label: t('charter_val_legs_single') },
            { value: 'double', label: t('charter_val_legs_double') },
          ]} onChange={(legs) => onChange({ legs })} />
        <NumberRow label={t('charter_field_points_per_win')} value={(value.pointsPerWin as number) ?? 1} onChange={(pointsPerWin) => onChange({ pointsPerWin })} />
        <NumberRow label={t('charter_field_points_per_loss')} value={(value.pointsPerLoss as number) ?? 0} onChange={(pointsPerLoss) => onChange({ pointsPerLoss })} />
        <WalkoverFields value={value} onChange={onChange} />
      </RulesSection>
      <RulesSection title={t('charter_field_season_start')}>
        <TextField label={t('charter_field_season_start')} value={(value.seasonStartDate as string) ?? ''} onChangeText={(seasonStartDate) => onChange({ seasonStartDate })} placeholder={t('date_format_placeholder')} />
        <TextField label={t('charter_field_season_end')} value={(value.seasonEndDate as string) ?? ''} onChangeText={(seasonEndDate) => onChange({ seasonEndDate })} placeholder={t('date_format_placeholder')} />
        <NumberRow label={t('charter_field_matchdays_per_week')} value={(value.matchdaysPerWeek as number) ?? 1} onChange={(matchdaysPerWeek) => onChange({ matchdaysPerWeek })} />
        <ToggleRow label={t('charter_field_auto_generate_schedule')} value={value.autoGenerateSchedule !== false} onChange={(autoGenerateSchedule) => onChange({ autoGenerateSchedule })} />
      </RulesSection>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Box League — v2.4 §4.2                                               */
/* ------------------------------------------------------------------ */
export function defaultBoxLeagueDisplay(): Record<string, unknown> {
  return {
    legs: 'single', pointsPerWin: 1, pointsPerLoss: 0,
    tiebreakerOrder: ['headToHead', 'setRatio', 'gameRatio', 'random'],
    walkoverPolicy: 'opponentAdvances', resultReportingWindowHours: 48,
    boxSize: 4, cycleLengthDays: 21, promoteCount: 1, relegateCount: 1,
  };
}

export function BoxLeagueRulesForm({ value, onChange, entryCount }: {
  value: Record<string, unknown>; onChange: (patch: Record<string, unknown>) => void; entryCount: number;
}) {
  const { t } = useTranslation();
  const boxSize = (value.boxSize as number) ?? 4;
  const boxes = (value.numberOfBoxes as number) ?? Math.max(1, Math.ceil(entryCount / boxSize));
  return (
    <>
      <RulesSection title={t('charter_section_format')}>
        <NumberRow label={t('charter_field_points_per_win')} value={(value.pointsPerWin as number) ?? 1} onChange={(pointsPerWin) => onChange({ pointsPerWin })} />
        <NumberRow label={t('charter_field_points_per_loss')} value={(value.pointsPerLoss as number) ?? 0} onChange={(pointsPerLoss) => onChange({ pointsPerLoss })} />
        <WalkoverFields value={value} onChange={onChange} />
      </RulesSection>
      <RulesSection title={t('family_box_title')}>
        <NumberRow label={t('charter_field_box_size')} value={boxSize} onChange={(v) => onChange({ boxSize: v })} />
        <NumberRow label={t('charter_field_cycle_length_days')} value={(value.cycleLengthDays as number) ?? 21} onChange={(cycleLengthDays) => onChange({ cycleLengthDays })} />
        <NumberRow label={t('charter_field_promote_count')} value={(value.promoteCount as number) ?? 1} onChange={(promoteCount) => onChange({ promoteCount })} />
        <NumberRow label={t('charter_field_relegate_count')} value={(value.relegateCount as number) ?? 1} onChange={(relegateCount) => onChange({ relegateCount })} />
        <Text style={fs.note}>
          {t('box_league_summary_line', {
            boxes, size: boxSize, days: (value.cycleLengthDays as number) ?? 21,
            promote: (value.promoteCount as number) ?? 1, relegate: (value.relegateCount as number) ?? 1,
          })}
        </Text>
      </RulesSection>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Team — v2.4 §5. `rubbers` mirrors SportConfig.entryShapes.team — a    */
/* sport-keyed data table, never a sport conditional.                   */
/* ------------------------------------------------------------------ */
export interface RubberSpec { type: 'singles' | 'doubles'; count: number }
const TEAM_RUBBER_DEFAULTS: Record<SportId, { teamSize: number; rubbers: RubberSpec[] }> = {
  tennis: { teamSize: 4, rubbers: [{ type: 'singles', count: 2 }, { type: 'doubles', count: 1 }] },
  padel: { teamSize: 6, rubbers: [{ type: 'doubles', count: 3 }] },
  pickleball: { teamSize: 4, rubbers: [{ type: 'singles', count: 2 }, { type: 'doubles', count: 1 }] },
};

export function defaultTeamDisplay(sportId: SportId): Record<string, unknown> {
  const shape = TEAM_RUBBER_DEFAULTS[sportId];
  return {
    structureType: 'bracket',
    teamSize: shape.teamSize,
    rubbers: shape.rubbers,
    rubberOrder: 'fixed',
    tieDecisionRule: 'mostRubbersWon',
    substitutionPolicy: 'betweenRubbersOnly',
    walkoverPolicy: 'opponentAdvances',
    resultReportingWindowHours: 48,
  };
}

export function TeamRulesForm({ value, onChange }: { value: Record<string, unknown>; onChange: (patch: Record<string, unknown>) => void }) {
  const { t } = useTranslation();
  const rubbers = (value.rubbers as RubberSpec[]) ?? [];
  const setRubber = (i: number, patch: Partial<RubberSpec>) => {
    const next = rubbers.map((r, idx) => (idx === i ? { ...r, ...patch } : r));
    onChange({ rubbers: next });
  };
  const addRubber = () => onChange({ rubbers: [...rubbers, { type: 'singles', count: 1 }] });
  const removeRubber = (i: number) => onChange({ rubbers: rubbers.filter((_, idx) => idx !== i) });

  return (
    <>
      <RulesSection title={t('charter_section_format')}>
        <SelectRow label={t('charter_field_structure_type')} value={(value.structureType as string) ?? 'bracket'}
          options={[
            { value: 'bracket', label: t('charter_val_structure_type_bracket') },
            { value: 'pool', label: t('charter_val_structure_type_pool') },
          ]} onChange={(structureType) => onChange({ structureType })} />
        <NumberRow label={t('charter_field_team_size')} value={(value.teamSize as number) ?? 4} onChange={(teamSize) => onChange({ teamSize })} />
        <SelectRow label={t('charter_field_rubber_order')} value={(value.rubberOrder as string) ?? 'fixed'}
          options={[
            { value: 'fixed', label: t('charter_val_rubber_order_fixed') },
            { value: 'captainsChoice', label: t('charter_val_rubber_order_captainsChoice') },
          ]} onChange={(rubberOrder) => onChange({ rubberOrder })} />
        <SelectRow label={t('charter_field_tie_decision_rule')} value={(value.tieDecisionRule as string) ?? 'mostRubbersWon'}
          options={[
            { value: 'mostRubbersWon', label: t('charter_val_tie_decision_mostRubbersWon') },
            { value: 'aggregateSets', label: t('charter_val_tie_decision_aggregateSets') },
            { value: 'aggregateGames', label: t('charter_val_tie_decision_aggregateGames') },
          ]} onChange={(tieDecisionRule) => onChange({ tieDecisionRule })} />
        <SelectRow label={t('charter_field_substitution_policy')} value={(value.substitutionPolicy as string) ?? 'betweenRubbersOnly'}
          options={[
            { value: 'notAllowed', label: t('charter_val_substitution_notAllowed') },
            { value: 'betweenRubbersOnly', label: t('charter_val_substitution_betweenRubbersOnly') },
          ]} onChange={(substitutionPolicy) => onChange({ substitutionPolicy })} />
        <WalkoverFields value={value} onChange={onChange} />
      </RulesSection>

      <RulesSection title={t('charter_field_rubbers')}>
        {rubbers.map((r, i) => (
          <View key={i} style={fs.rubberRow}>
            <View style={{ flex: 1 }}>
              <SelectRow label={t('charter_field_entry_type')} value={r.type}
                options={[
                  { value: 'singles', label: t('charter_val_entry_type_singles') },
                  { value: 'doubles', label: t('charter_val_entry_type_doubles') },
                ]} onChange={(type) => setRubber(i, { type: type as 'singles' | 'doubles' })} />
              <NumberRow label={t('rubber_count_label')} value={r.count} onChange={(count) => setRubber(i, { count })} />
            </View>
            <Chip label={t('rubber_remove_action')} onPress={() => removeRubber(i)} />
          </View>
        ))}
        <Chip label={t('rubber_add_btn')} onPress={addRubber} />
      </RulesSection>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Custom — v2.4 §7. Stage-graph composer: an ordered list of stages,   */
/* each with a stage type + that type's own rules section, plus a       */
/* progression rule between consecutive stages.                        */
/* ------------------------------------------------------------------ */
export type CustomStageType = 'ladder' | 'bracket' | 'pool' | 'swiss';
export interface CustomStageSpec {
  type: CustomStageType;
  config: Record<string, unknown>;
  fromCondition?: { type: 'top-n-exit'; n: number } | { type: 'winner-advances' };
}

export function defaultCustomStage(type: CustomStageType, sportId: SportId): CustomStageSpec {
  if (type === 'ladder') return { type, config: defaultLadderDisplay('standard') };
  if (type === 'bracket') return { type, config: defaultBracketDisplay('single') };
  if (type === 'swiss') return { type, config: defaultPoolDisplay('swiss') };
  return { type, config: defaultPoolDisplay('roundRobin') };
}

export function CustomStageComposer({ stages, onChange, sportId }: {
  stages: CustomStageSpec[]; onChange: (stages: CustomStageSpec[]) => void; sportId: SportId;
}) {
  const { t } = useTranslation();
  const f = useFonts2();

  const addStage = () => {
    const next: CustomStageSpec = defaultCustomStage('bracket', sportId);
    next.fromCondition = { type: 'top-n-exit', n: 2 };
    onChange([...stages, next]);
  };
  const removeStage = (i: number) => onChange(stages.filter((_, idx) => idx !== i));
  const patchStage = (i: number, patch: Partial<CustomStageSpec>) =>
    onChange(stages.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));

  const stageTypeOptions: { value: CustomStageType; label: string }[] = [
    { value: 'ladder', label: t('fmt_engine_ladder') },
    { value: 'bracket', label: t('fmt_engine_bracket') },
    { value: 'pool', label: t('fmt_engine_pool') },
    { value: 'swiss', label: t('fmt_engine_swiss') },
  ];

  return (
    <View>
      <Text style={[fs.sectionTitle, { fontFamily: f.bodyBold }]}>{t('custom_stages_title')}</Text>
      {stages.length === 0 ? <Text style={fs.note}>{t('custom_min_stage_hint')}</Text> : null}
      {stages.map((stage, i) => (
        <View key={i} style={fs.customStageCard}>
          <View style={fs.customStageHead}>
            <Text style={[fs.rowLabel, { fontFamily: f.bodyBold }]}>{t('custom_stage_label', { n: i + 1 })}</Text>
            {stages.length > 1 ? <Chip label={t('custom_remove_stage')} onPress={() => removeStage(i)} /> : null}
          </View>
          <SelectRow label={t('custom_stage_type_label')} value={stage.type} options={stageTypeOptions}
            onChange={(type) => patchStage(i, defaultCustomStage(type, sportId))} />
          {i > 0 ? (
            <SelectRow label={t('custom_progression_label')}
              value={stage.fromCondition?.type === 'winner-advances' ? 'winner-advances' : 'top-n-exit'}
              options={[
                { value: 'top-n-exit', label: t('custom_progression_top_n_input') },
                { value: 'winner-advances', label: t('custom_progression_winner_advances') },
              ]}
              onChange={(kind) => patchStage(i, {
                fromCondition: kind === 'winner-advances' ? { type: 'winner-advances' } : { type: 'top-n-exit', n: 2 },
              })} />
          ) : null}
          {i > 0 && stage.fromCondition?.type === 'top-n-exit' ? (
            <NumberRow label={t('custom_progression_top_n_input')} value={stage.fromCondition.n}
              onChange={(n) => patchStage(i, { fromCondition: { type: 'top-n-exit', n } })} />
          ) : null}
          {stage.type === 'ladder' ? <LadderRulesForm value={stage.config} onChange={(patch) => patchStage(i, { config: { ...stage.config, ...patch } })} /> : null}
          {stage.type === 'bracket' ? <BracketRulesForm value={stage.config} onChange={(patch) => patchStage(i, { config: { ...stage.config, ...patch } })} /> : null}
          {(stage.type === 'pool' || stage.type === 'swiss') ? <PoolRulesForm value={stage.config} onChange={(patch) => patchStage(i, { config: { ...stage.config, ...patch } })} /> : null}
        </View>
      ))}
      <Chip label={t('custom_add_stage_btn')} onPress={addStage} />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Review step support — maps a raw rules-object key to its i18n label  */
/* key (reusing the same charter_field_* keys the forms above render), */
/* so "changed from defaults" can show a real label, not a raw JS key.  */
/* ------------------------------------------------------------------ */
export const FIELD_LABEL_KEYS: Record<string, string> = {
  gender: 'charter_field_gender', entryType: 'charter_field_entry_type', capacity: 'charter_field_capacity',
  initialSeeding: 'charter_field_initial_seeding', lateJoinPolicy: 'charter_field_late_join_policy',
  challengeResponseWindowHours: 'charter_field_challenge_response_window', challengeReachUp: 'charter_field_challenge_reach_up',
  challengeReachDown: 'charter_field_challenge_reach_down', leaveDaysPerCycle: 'charter_field_leave_days_per_cycle',
  leavePlayersCountTowardReach: 'charter_field_leave_counts_toward_reach', maxRematchesPerPairPerCycle: 'charter_field_max_rematches_per_cycle',
  allowConsecutiveRematches: 'charter_field_allow_consecutive_rematches', maxConcurrentChallengesPerPlayer: 'charter_field_max_concurrent_challenges',
  winnerCooldownHours: 'charter_field_winner_cooldown', loserCooldownHours: 'charter_field_loser_cooldown',
  resultUpdateMode: 'charter_field_result_update_mode', matchDeadlineDaysAfterAccept: 'charter_field_match_deadline_after_accept',
  resultReportingWindowHours: 'charter_field_result_reporting_window', noShowPolicy: 'charter_field_noshow_policy',
  declinePenalty: 'charter_field_decline_penalty', maxDeclinesBeforePenalty: 'charter_field_max_declines_before_penalty',
  endOfCycleFormat: 'charter_field_end_of_cycle_format', topNKnockoutSize: 'charter_field_topn_knockout_size',
  pointsPerWin: 'charter_field_points_per_win', pointsPerLoss: 'charter_field_points_per_loss',
  drawSize: 'charter_field_draw_size', byePolicy: 'charter_field_bye_policy', seedingMethod: 'charter_field_seeding_method',
  numberOfProtectedSeeds: 'charter_field_protected_seeds', consolationMatch: 'charter_field_consolation_match',
  matchDeadlinePerRoundDays: 'charter_field_match_deadline_per_round', walkoverPolicy: 'charter_field_walkover_policy',
  bracketResetOnFinal: 'charter_field_bracket_reset_on_final', compassDirections: 'charter_field_compass_directions',
  consolationEntryRounds: 'charter_field_consolation_entry_rounds', feedInRounds: 'charter_field_feed_in_rounds',
  legs: 'charter_field_legs', tiebreakerOrder: 'charter_field_tiebreaker_order',
  numberOfGroups: 'charter_field_number_of_groups', advancingPerGroup: 'charter_field_advancing_per_group',
  crossGroupSeeding: 'charter_field_cross_group_seeding', numberOfRounds: 'charter_field_number_of_rounds',
  byeHandling: 'charter_field_bye_handling',
  seasonStartDate: 'charter_field_season_start', seasonEndDate: 'charter_field_season_end',
  matchdaysPerWeek: 'charter_field_matchdays_per_week', autoGenerateSchedule: 'charter_field_auto_generate_schedule',
  boxSize: 'charter_field_box_size', numberOfBoxes: 'charter_field_number_of_boxes',
  cycleLengthDays: 'charter_field_cycle_length_days', promoteCount: 'charter_field_promote_count',
  relegateCount: 'charter_field_relegate_count',
  structureType: 'charter_field_structure_type', teamSize: 'charter_field_team_size', rubbers: 'charter_field_rubbers',
  rubberOrder: 'charter_field_rubber_order', tieDecisionRule: 'charter_field_tie_decision_rule',
  substitutionPolicy: 'charter_field_substitution_policy',
};

/** Every key present in `defaults` whose value in `current` differs — `variant` is structural (picked via the format tile), never shown as a "changed" delta. */
export function diffFromDefaults(
  current: Record<string, unknown>,
  defaults: Record<string, unknown>,
): { key: string; value: unknown }[] {
  return Object.keys(defaults)
    .filter((k) => k !== 'variant')
    .filter((k) => JSON.stringify(current[k]) !== JSON.stringify(defaults[k]))
    .map((key) => ({ key, value: current[key] }));
}

const fs = StyleSheet.create({
  section: { marginBottom: space.lg },
  sectionTitle: { fontSize: 13.5, color: color.ink, marginBottom: space.sm },
  row: { marginBottom: space.md },
  rowLabel: { fontSize: 13, color: color.ink2, marginBottom: space.xs },
  rowHint: { fontSize: 11.5, color: color.ink3, marginTop: 2 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  toggleRow: { flexDirection: 'row', alignItems: 'center' },
  note: { fontSize: 12, color: color.ink3, lineHeight: 17, marginTop: space.xs },
  rubberRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, marginBottom: space.sm },
  customStageCard: {
    backgroundColor: color.card, borderRadius: 14, borderWidth: 1, borderColor: color.line,
    padding: space.md, marginBottom: space.md,
  },
  customStageHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm },
});
