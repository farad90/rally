/**
 * Charter document (v2.3 §3) — one canonical renderer for CharterData,
 * reused by app/charter-render/[competitionId].tsx (the bot's headless
 * PDF capture target) and LadderView's Info segment (in-app). Composes
 * entirely through src/i18n's t()/fmtNum/fmtDate — CharterData carries
 * only resolved config, never prose, same "canonical data, renderer
 * composes" split as feed.tsx's cards vs activity.service.ts.
 *
 * Rendered as label/value rows under section headers (the existing
 * Settings-screen pattern — Card + ListRow) rather than freeform prose
 * paragraphs: still "not raw JSON," and reuses the app's own design
 * system instead of inventing document typography from scratch.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card, ListRow, useFonts2 } from '@/components/ui';
import { color, space } from '@/theme/tokens';
import { fmtDate, fmtNum } from '@/i18n';
import {
  BracketRules, CharterData, LadderRules, PoolRules, ScoringFormatConfig, Tiebreaker,
} from '@/api/types';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const f = useFonts2();
  return (
    <View style={s.section}>
      <Text style={[s.sectionTitle, { fontFamily: f.bodyBold }]}>{title}</Text>
      <Card>{children}</Card>
    </View>
  );
}

type Field = { key: string; label: string; value: string };
function Fields({ fields }: { fields: Field[] }) {
  return (
    <>
      {fields.map((f) => (
        <ListRow key={f.key} label={f.label} value={f.value} />
      ))}
    </>
  );
}

function LadderCharter({ rules }: { rules: LadderRules }) {
  const { t } = useTranslation();
  const hours = (n: number) => t('charter_unit_hours', { n: fmtNum(n) });
  const days = (n: number) => t('charter_unit_days', { n: fmtNum(n) });
  const yesNo = (b: boolean) => t(b ? 'charter_val_yes' : 'charter_val_no');

  const eligibility: Field[] = [
    { key: 'gender', label: t('charter_field_gender'), value: t(`charter_val_gender_${rules.gender}`) },
    { key: 'entryType', label: t('charter_field_entry_type'), value: t(`charter_val_entry_type_${rules.entryType}`) },
    { key: 'capacity', label: t('charter_field_capacity'), value: fmtNum(rules.capacity) },
  ];

  const registration: Field[] = [
    { key: 'initialSeeding', label: t('charter_field_initial_seeding'), value: t(`charter_val_seeding_${rules.initialSeeding}`) },
    { key: 'lateJoinPolicy', label: t('charter_field_late_join_policy'), value: t(`charter_val_late_join_${rules.lateJoinPolicy}`) },
    ...(rules.registrationCutoff
      ? [{ key: 'registrationCutoff', label: t('charter_field_registration_cutoff'), value: fmtDate(new Date(rules.registrationCutoff), { day: '2-digit', month: 'short', year: 'numeric' }) }]
      : []),
  ];

  const challenge: Field[] = [
    { key: 'responseWindow', label: t('charter_field_challenge_response_window'), value: hours(rules.challengeResponseWindowHours) },
    { key: 'reachUp', label: t('charter_field_challenge_reach_up'), value: fmtNum(rules.challengeReachUp) },
    { key: 'reachDown', label: t('charter_field_challenge_reach_down'), value: fmtNum(rules.challengeReachDown) },
    { key: 'leaveDays', label: t('charter_field_leave_days_per_cycle'), value: days(rules.leaveDaysPerCycle) },
    { key: 'leaveCounts', label: t('charter_field_leave_counts_toward_reach'), value: yesNo(rules.leavePlayersCountTowardReach) },
    { key: 'maxRematches', label: t('charter_field_max_rematches_per_cycle'), value: fmtNum(rules.maxRematchesPerPairPerCycle) },
    { key: 'allowConsecutive', label: t('charter_field_allow_consecutive_rematches'), value: yesNo(rules.allowConsecutiveRematches) },
    { key: 'maxConcurrent', label: t('charter_field_max_concurrent_challenges'), value: fmtNum(rules.maxConcurrentChallengesPerPlayer) },
    { key: 'winnerCooldown', label: t('charter_field_winner_cooldown'), value: hours(rules.winnerCooldownHours) },
    { key: 'loserCooldown', label: t('charter_field_loser_cooldown'), value: hours(rules.loserCooldownHours) },
    { key: 'resultUpdateMode', label: t('charter_field_result_update_mode'), value: t(`charter_val_result_update_${rules.resultUpdateMode}`) },
  ];

  const matchHandling: Field[] = [
    { key: 'matchDeadline', label: t('charter_field_match_deadline_after_accept'), value: days(rules.matchDeadlineDaysAfterAccept) },
    { key: 'reportingWindow', label: t('charter_field_result_reporting_window'), value: hours(rules.resultReportingWindowHours) },
    { key: 'noShowPolicy', label: t('charter_field_noshow_policy'), value: t(`charter_val_noshow_${rules.noShowPolicy}`) },
    { key: 'declinePenalty', label: t('charter_field_decline_penalty'), value: t(`charter_val_decline_${rules.declinePenalty}`) },
    { key: 'maxDeclines', label: t('charter_field_max_declines_before_penalty'), value: fmtNum(rules.maxDeclinesBeforePenalty) },
  ];

  const endOfCycle: Field[] = [
    { key: 'format', label: t('charter_field_end_of_cycle_format'), value: t(`charter_val_end_of_cycle_${rules.endOfCycleFormat}`) },
    ...(rules.topNKnockoutSize
      ? [{ key: 'topN', label: t('charter_field_topn_knockout_size'), value: fmtNum(rules.topNKnockoutSize) }]
      : []),
  ];

  return (
    <>
      <Section title={t('charter_section_eligibility')}><Fields fields={eligibility} /></Section>
      <Section title={t('charter_section_registration')}><Fields fields={registration} /></Section>
      <Section title={t('charter_section_challenge')}><Fields fields={challenge} /></Section>
      <Section title={t('charter_section_match_handling')}><Fields fields={matchHandling} /></Section>
      <Section title={t('charter_section_end_of_cycle')}><Fields fields={endOfCycle} /></Section>
    </>
  );
}

function BracketCharter({ rules }: { rules: BracketRules }) {
  const { t } = useTranslation();
  const days = (n: number) => t('charter_unit_days', { n: fmtNum(n) });
  const hours = (n: number) => t('charter_unit_hours', { n: fmtNum(n) });
  const yesNo = (b: boolean) => t(b ? 'charter_val_yes' : 'charter_val_no');

  const format: Field[] = [
    { key: 'variant', label: t('charter_field_variant'), value: t(`charter_val_bracket_variant_${rules.variant}`) },
    ...(rules.drawSize
      ? [{ key: 'drawSize', label: t('charter_field_draw_size'), value: fmtNum(rules.drawSize) }]
      : []),
  ];

  const seeding: Field[] = [
    { key: 'byePolicy', label: t('charter_field_bye_policy'), value: t(`charter_val_bye_policy_${rules.byePolicy}`) },
    { key: 'seedingMethod', label: t('charter_field_seeding_method'), value: t(`charter_val_seeding_method_${rules.seedingMethod}`) },
    { key: 'protectedSeeds', label: t('charter_field_protected_seeds'), value: fmtNum(rules.numberOfProtectedSeeds) },
  ];

  const matchHandling: Field[] = [
    { key: 'matchDeadline', label: t('charter_field_match_deadline_per_round'), value: days(rules.matchDeadlinePerRoundDays) },
    { key: 'walkoverPolicy', label: t('charter_field_walkover_policy'), value: t(`charter_val_walkover_${rules.walkoverPolicy}`) },
    { key: 'reportingWindow', label: t('charter_field_result_reporting_window'), value: hours(rules.resultReportingWindowHours) },
    { key: 'consolationMatch', label: t('charter_field_consolation_match'), value: yesNo(rules.consolationMatch) },
  ];

  const variantDetails: Field[] = [
    ...(rules.variant === 'double' && rules.bracketResetOnFinal !== undefined
      ? [{ key: 'bracketReset', label: t('charter_field_bracket_reset_on_final'), value: yesNo(rules.bracketResetOnFinal) }]
      : []),
    ...(rules.variant === 'compass' && rules.compassDirections
      ? [{ key: 'compassDirections', label: t('charter_field_compass_directions'), value: rules.compassDirections.map((d) => t(`charter_val_compass_${d}`)).join(t('charter_list_separator')) }]
      : []),
    ...(rules.variant === 'consolation' && rules.consolationEntryRounds
      ? [{ key: 'consolationEntryRounds', label: t('charter_field_consolation_entry_rounds'), value: rules.consolationEntryRounds.map((v) => fmtNum(v)).join(t('charter_list_separator')) }]
      : []),
    ...(rules.variant === 'feedIn' && rules.feedInRounds
      ? [{ key: 'feedInRounds', label: t('charter_field_feed_in_rounds'), value: rules.feedInRounds.map((v) => fmtNum(v)).join(t('charter_list_separator')) }]
      : []),
  ];

  return (
    <>
      <Section title={t('charter_section_format')}><Fields fields={format} /></Section>
      <Section title={t('charter_section_seeding')}><Fields fields={seeding} /></Section>
      <Section title={t('charter_section_match_handling')}><Fields fields={matchHandling} /></Section>
      {variantDetails.length ? <Section title={t('charter_section_variant_details')}><Fields fields={variantDetails} /></Section> : null}
    </>
  );
}

function tiebreakerLabel(t: (k: string) => string, tb: Tiebreaker) {
  return t(`charter_val_tiebreaker_${tb}`);
}

function PoolCharter({ rules }: { rules: PoolRules }) {
  const { t } = useTranslation();
  const hours = (n: number) => t('charter_unit_hours', { n: fmtNum(n) });

  const format: Field[] = [
    { key: 'variant', label: t('charter_field_variant'), value: t(`charter_val_pool_variant_${rules.variant}`) },
    { key: 'legs', label: t('charter_field_legs'), value: t(`charter_val_legs_${rules.legs}`) },
  ];

  const scoring: Field[] = [
    { key: 'pointsPerWin', label: t('charter_field_points_per_win'), value: fmtNum(rules.pointsPerWin) },
    { key: 'pointsPerLoss', label: t('charter_field_points_per_loss'), value: fmtNum(rules.pointsPerLoss) },
    { key: 'tiebreakerOrder', label: t('charter_field_tiebreaker_order'), value: rules.tiebreakerOrder.map((tb) => tiebreakerLabel(t, tb)).join(t('charter_list_separator')) },
  ];

  const matchHandling: Field[] = [
    { key: 'walkoverPolicy', label: t('charter_field_walkover_policy'), value: t(`charter_val_walkover_${rules.walkoverPolicy}`) },
    { key: 'reportingWindow', label: t('charter_field_result_reporting_window'), value: hours(rules.resultReportingWindowHours) },
  ];

  const groups: Field[] = [
    ...(rules.numberOfGroups
      ? [{ key: 'numberOfGroups', label: t('charter_field_number_of_groups'), value: fmtNum(rules.numberOfGroups) }]
      : []),
    ...(rules.advancingPerGroup !== undefined
      ? [{ key: 'advancingPerGroup', label: t('charter_field_advancing_per_group'), value: fmtNum(rules.advancingPerGroup) }]
      : []),
    ...(rules.crossGroupSeeding
      ? [{ key: 'crossGroupSeeding', label: t('charter_field_cross_group_seeding'), value: t(`charter_val_cross_group_${rules.crossGroupSeeding}`) }]
      : []),
  ];

  const swiss: Field[] = [
    ...(rules.numberOfRounds
      ? [{ key: 'numberOfRounds', label: t('charter_field_number_of_rounds'), value: fmtNum(rules.numberOfRounds) }]
      : []),
    ...(rules.byeHandling
      ? [{ key: 'byeHandling', label: t('charter_field_bye_handling'), value: t(`charter_val_bye_handling_${rules.byeHandling}`) }]
      : []),
  ];

  return (
    <>
      <Section title={t('charter_section_format')}><Fields fields={format} /></Section>
      <Section title={t('charter_section_scoring')}><Fields fields={scoring} /></Section>
      <Section title={t('charter_section_match_handling')}><Fields fields={matchHandling} /></Section>
      {rules.variant === 'groupKnockout' && groups.length ? <Section title={t('charter_section_groups')}><Fields fields={groups} /></Section> : null}
      {rules.variant === 'swiss' && swiss.length ? <Section title={t('charter_section_swiss')}><Fields fields={swiss} /></Section> : null}
    </>
  );
}

type ScoringFieldsCtx = { t: (key: string, opts?: Record<string, unknown>) => string; yesNo: (b: boolean) => string };

// One entry per sport, per CLAUDE.md's "a new sport costs one config entry,
// never a service change" rule — a plain data table, not an if/else on
// `config.sport`, so a fourth sport means adding a key here, nothing else.
const SCORING_FIELDS: { [S in ScoringFormatConfig['sport']]: (
  config: Extract<ScoringFormatConfig, { sport: S }>, ctx: ScoringFieldsCtx,
) => Field[] } = {
  tennis: (config, { t, yesNo }) => [
    { key: 'preset', label: t('charter_field_scoring_preset'), value: t(`charter_val_tennis_preset_${config.preset}`) },
    { key: 'noAd', label: t('charter_field_no_ad'), value: yesNo(config.noAd) },
  ],
  padel: (config, { t, yesNo }) => [
    { key: 'goldenPoint', label: t('charter_field_golden_point'), value: yesNo(config.goldenPoint) },
  ],
  pickleball: (config, { t, yesNo }) => [
    { key: 'pointsToWin', label: t('charter_field_points_to_win'), value: fmtNum(config.pointsToWin) },
    { key: 'winBy2', label: t('charter_field_win_by_2'), value: yesNo(config.winBy2) },
    { key: 'gamesToWin', label: t('charter_field_games_to_win'), value: fmtNum(config.gamesToWin) },
  ],
};

function ScoringSection({ config }: { config: ScoringFormatConfig }) {
  const { t } = useTranslation();
  const yesNo = (b: boolean) => t(b ? 'charter_val_yes' : 'charter_val_no');

  const buildFields = SCORING_FIELDS[config.sport] as (
    config: ScoringFormatConfig, ctx: ScoringFieldsCtx,
  ) => Field[];
  const fields = buildFields(config, { t, yesNo });

  return <Section title={t('charter_section_scoring_format')}><Fields fields={fields} /></Section>;
}

export function CharterDocument({ data }: { data: CharterData }) {
  const { t } = useTranslation();
  const f = useFonts2();

  return (
    <View testID="charter-render-doc">
      <View style={s.header}>
        <Text style={[s.compName, { fontFamily: f.display }]}>{data.competitionName}</Text>
        {data.communityName ? <Text style={[s.meta, { fontFamily: f.body }]}>{data.communityName}</Text> : null}
        <Text style={[s.meta, { fontFamily: f.body }]}>
          {t('charter_generated_on', { date: fmtDate(new Date(data.createdAt), { day: '2-digit', month: 'long', year: 'numeric' }) })}
        </Text>
      </View>

      {data.formatType === 'ladder' ? <LadderCharter rules={data.formatRulesConfig as LadderRules} /> : null}
      {data.formatType === 'bracket' ? <BracketCharter rules={data.formatRulesConfig as BracketRules} /> : null}
      {data.formatType === 'pool' ? <PoolCharter rules={data.formatRulesConfig as PoolRules} /> : null}

      <ScoringSection config={data.scoringFormatConfig} />
    </View>
  );
}

const s = StyleSheet.create({
  header: { paddingBottom: space.md },
  compName: { fontSize: 22, color: color.ink, letterSpacing: -0.4 },
  meta: { fontSize: 13, color: color.ink2, marginTop: 2 },
  section: { marginTop: space.md },
  sectionTitle: { fontSize: 13, color: color.ink2, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: space.xs, paddingHorizontal: 2 },
});
