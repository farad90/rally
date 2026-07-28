/**
 * New competition — Stage 8.7 rewrite. A 5-step wizard replacing the
 * Stage 7.5 defaults-only flow (format -> name/sport/entries, zero rule
 * fields, no role gate): format tile picker (all 15 tiles, all real) ->
 * basics (name/sport/community/dates/entries) -> rules (family-specific
 * form, preset-first) -> registration (open/invite/approval, capacity,
 * waitlist — separate from community Membership joinPolicy) -> review
 * (changed-from-defaults summary, then create). Entry point is
 * role-gated: only an active manager of a community (`Membership.role
 * === 'manager'`, the established club_manager convention — see
 * community/[id].tsx's `managerTag`) can reach the format picker at all,
 * since every competition here belongs to a community.
 */
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import {
  Btn, Card, Chip, ChipRow, Screen, StepHeader, TextField, Toggle, UserSearchPicker, useFonts2,
} from '@/components/ui';
import {
  BracketRulesForm, BracketVariant, BoxLeagueRulesForm, CustomStageComposer, CustomStageSpec,
  FIELD_LABEL_KEYS, LadderRulesForm, LeagueRulesForm, PoolRulesForm, PoolVariant, ScoringFormatSection,
  TeamRulesForm, defaultBoxLeagueDisplay, defaultBracketDisplay, defaultCustomStage, defaultLadderDisplay,
  defaultLeagueDisplay, defaultPoolDisplay, defaultScoringDisplay, defaultTeamDisplay, diffFromDefaults,
} from '@/components/competition-forms';
import { SPORT_CONFIGS } from '@/components/explore';
import { useAuthStore } from '@/store/auth';
import { useCompetitionsStore } from '@/store/competitions';
import { useCommunityStore } from '@/store/community';
import { ApiError } from '@/api/errors';
import { FormatType, SportId, UserSearchResult } from '@/api/types';
import { fmtNum } from '@/i18n';
import { color, radius, shadow, space } from '@/theme/tokens';

/* ------------------------------------------------------------------ */
/* Format catalog — 15 tiles / 9 families (v2 §2.2 / v2.4). All real     */
/* now: every tile maps to a {formatType, variant?} the backend actually */
/* seeds (Stage 8.7 phase 1). `preset` marks Mini Tournament/Challenge   */
/* Series — tile straight to basics, no family rules step (v2.4 §6).    */
/* ------------------------------------------------------------------ */
interface FormatTile {
  key: string; descKey: string; icon: keyof typeof Feather.glyphMap;
  formatType: FormatType; variant?: string; preset?: 'mini' | 'challengeSeries';
  /** Stage 8.8 honesty guard — set only for bracket variants whose engine
   *  still executes as plain single-elimination underneath (see Item 0 in
   *  VERIFICATION-REPORT.md's Stage 8.7 resolution). Tile stays visible,
   *  just non-selectable, until its engine work lands and its variant is
   *  re-enabled individually. */
  unavailable?: boolean;
}
interface FormatFamily { key: string; tiles: FormatTile[] }

const FORMAT_FAMILIES: FormatFamily[] = [
  { key: 'family_ladder_title', tiles: [
    { key: 'format_ladder', descKey: 'format_ladder_desc', icon: 'trending-up', formatType: 'ladder' },
  ] },
  { key: 'family_bracket_title', tiles: [
    { key: 'format_single_elim', descKey: 'format_single_elim_desc', icon: 'git-merge', formatType: 'bracket', variant: 'single' },
    { key: 'format_double_elim', descKey: 'format_double_elim_desc', icon: 'git-merge', formatType: 'bracket', variant: 'double', unavailable: true },
    { key: 'format_compass', descKey: 'format_compass_desc', icon: 'compass', formatType: 'bracket', variant: 'compass', unavailable: true },
    { key: 'format_consolation', descKey: 'format_consolation_desc', icon: 'shuffle', formatType: 'bracket', variant: 'consolation', unavailable: true },
    { key: 'format_feed_in', descKey: 'format_feed_in_desc', icon: 'corner-down-right', formatType: 'bracket', variant: 'feedIn', unavailable: true },
  ] },
  { key: 'family_pool_title', tiles: [
    { key: 'format_round_robin', descKey: 'format_round_robin_desc', icon: 'repeat', formatType: 'pool', variant: 'roundRobin' },
    { key: 'format_group_knockout', descKey: 'format_group_knockout_desc', icon: 'layers', formatType: 'pool', variant: 'groupKnockout' },
    { key: 'format_swiss', descKey: 'format_swiss_desc', icon: 'shuffle', formatType: 'pool', variant: 'swiss' },
  ] },
  { key: 'family_league_title', tiles: [
    { key: 'format_league', descKey: 'format_league_desc', icon: 'calendar', formatType: 'league' },
  ] },
  { key: 'family_box_title', tiles: [
    { key: 'format_box_league', descKey: 'format_box_league_desc', icon: 'grid', formatType: 'box' },
  ] },
  { key: 'family_team_title', tiles: [
    { key: 'format_team', descKey: 'format_team_desc', icon: 'users', formatType: 'team' },
  ] },
  { key: 'family_mini_title', tiles: [
    { key: 'format_mini_tournament', descKey: 'format_mini_tournament_desc', icon: 'award', formatType: 'bracket', variant: 'single', preset: 'mini' },
  ] },
  { key: 'family_challenge_series_title', tiles: [
    { key: 'format_challenge_series', descKey: 'format_challenge_series_desc', icon: 'zap', formatType: 'ladder', variant: 'challengeSeries', preset: 'challengeSeries' },
  ] },
  { key: 'family_custom_title', tiles: [
    { key: 'format_custom', descKey: 'format_custom_desc', icon: 'sliders', formatType: 'custom' },
  ] },
];

type Step = 'format' | 'basics' | 'rules' | 'registration' | 'review';
const STEPS: Step[] = ['format', 'basics', 'rules', 'registration', 'review'];

function defaultsForTile(tile: FormatTile, sportId: SportId): Record<string, unknown> {
  if (tile.formatType === 'ladder') return defaultLadderDisplay(tile.variant === 'challengeSeries' ? 'challengeSeries' : 'standard');
  if (tile.formatType === 'bracket') return defaultBracketDisplay((tile.variant as BracketVariant) ?? 'single');
  if (tile.formatType === 'pool') return defaultPoolDisplay((tile.variant as PoolVariant) ?? 'roundRobin');
  if (tile.formatType === 'league') return defaultLeagueDisplay();
  if (tile.formatType === 'box') return defaultBoxLeagueDisplay();
  if (tile.formatType === 'team') return defaultTeamDisplay(sportId);
  return {};
}

function formatDisplayValue(v: unknown): string {
  if (typeof v === 'number') return fmtNum(v);
  if (typeof v === 'boolean') return v ? '✓' : '✕';
  if (Array.isArray(v)) {
    return v
      .map((item) => (typeof item === 'object' && item !== null ? JSON.stringify(item) : String(item)))
      .join(', ');
  }
  return String(v ?? '');
}

export default function NewCompetition() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const createCompetition = useCompetitionsStore((s) => s.createCompetition);
  const managed = useCommunityStore((s) => s.managed);
  const fetchManagedCommunities = useCommunityStore((s) => s.fetchManagedCommunities);

  const [managedLoaded, setManagedLoaded] = useState(false);
  useEffect(() => {
    fetchManagedCommunities().finally(() => setManagedLoaded(true));
  }, [fetchManagedCommunities]);

  const [step, setStep] = useState<Step>('format');
  const [tile, setTile] = useState<FormatTile | null>(null);
  const [miniStructure, setMiniStructure] = useState<'bracket' | 'pool'>('bracket');

  const [name, setName] = useState('');
  const [sportId, setSportId] = useState<SportId>('tennis');
  const [communityId, setCommunityId] = useState<string | undefined>();
  const [startDate, setStartDate] = useState('');
  const [venue, setVenue] = useState('');
  const [extraEntries, setExtraEntries] = useState<UserSearchResult[]>([]);
  const [showPicker, setShowPicker] = useState(false);

  const [scoringFormatConfig, setScoringFormatConfig] = useState<Record<string, unknown>>({});
  const [formatRulesConfig, setFormatRulesConfig] = useState<Record<string, unknown>>({});
  const [ruleDefaults, setRuleDefaults] = useState<Record<string, unknown>>({});
  const [customStages, setCustomStages] = useState<CustomStageSpec[]>([]);
  const [registration, setRegistration] = useState<{ mode: 'open' | 'invite' | 'approval'; capacity: string; waitlist: boolean }>({ mode: 'open', capacity: '', waitlist: false });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [touched, setTouched] = useState(false);

  const effectiveFormatType: FormatType | undefined =
    tile?.preset === 'mini' ? miniStructure : tile?.formatType;
  const effectiveVariant =
    tile?.preset === 'mini' ? (miniStructure === 'bracket' ? 'single' : 'roundRobin') : tile?.variant;
  const isPreset = tile?.preset === 'mini' || tile?.preset === 'challengeSeries';

  const applyTileDefaults = (t: FormatTile, sport: SportId) => {
    setScoringFormatConfig(defaultScoringDisplay(sport));
    if (t.formatType === 'custom') {
      setCustomStages([defaultCustomStage('pool', sport)]);
      setFormatRulesConfig({});
      setRuleDefaults({});
      return;
    }
    const effectiveTile: FormatTile =
      t.preset === 'mini' ? { ...t, formatType: miniStructure, variant: miniStructure === 'bracket' ? 'single' : 'roundRobin' } : t;
    const defaults = defaultsForTile(effectiveTile, sport);
    setFormatRulesConfig(defaults);
    setRuleDefaults(defaults);
  };

  const onPickFormat = (t: FormatTile) => {
    if (t.unavailable) return;
    setTile(t);
    setTouched(true);
    applyTileDefaults(t, sportId);
    setStep('basics');
  };

  // Mini Tournament's structure toggle changes which family's defaults apply.
  useEffect(() => {
    if (tile?.preset === 'mini') applyTileDefaults(tile, sportId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [miniStructure]);

  const goStep = (delta: 1 | -1) => {
    const i = STEPS.indexOf(step);
    const next = STEPS[i + delta];
    if (next) setStep(next);
    else if (delta === -1) router.back();
  };

  const confirmDiscard = () => {
    if (!touched) { router.back(); return; }
    Alert.alert(t('create_discard_title'), t('create_discard_body'), [
      { text: t('create_discard_keep'), style: 'cancel' },
      { text: t('create_discard_confirm'), style: 'destructive', onPress: () => router.back() },
    ]);
  };

  const onAddEntry = (picked: UserSearchResult) => {
    if (picked.id === user?.id || extraEntries.some((e) => e.id === picked.id)) return;
    setExtraEntries((entries) => [...entries, picked]);
    setShowPicker(false);
  };

  const onCreate = async () => {
    if (!user || !tile || !name.trim() || !communityId || submitting) return;
    setSubmitting(true);
    setError(undefined);
    try {
      const entryType = effectiveFormatType === 'team' ? ('team' as const) : ('player' as const);
      const entries = [
        { type: entryType, memberUserIds: [user.id], name: user.name },
        ...extraEntries.map((u) => ({ type: entryType, memberUserIds: [u.id], name: u.name })),
      ];
      const dto: Record<string, unknown> = {
        sportId, name: name.trim(), communityId,
        formatType: effectiveFormatType,
        entries,
        scoringFormatConfig,
        registrationConfig: {
          mode: registration.mode,
          capacity: registration.capacity ? Number(registration.capacity) : undefined,
          waitlist: registration.waitlist,
        },
        schedulingConfig: startDate ? { startDate } : {},
        venuesConfig: venue ? { venueName: venue } : {},
      };
      if (effectiveFormatType === 'custom') {
        dto.stages = customStages.map((s) => ({ type: s.type, config: s.config, ...(s.fromCondition ? { fromCondition: s.fromCondition } : {}) }));
      } else {
        dto.formatRulesConfig = { ...formatRulesConfig, variant: effectiveVariant };
      }
      await createCompetition(dto);
      await useCompetitionsStore.getState().fetchMine();
      router.dismissTo({ pathname: '/(tabs)/competitions' });
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError) setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  /* ---- gate: club_manager / community-scoped ---- */
  if (managedLoaded && managed.length === 0) {
    return (
      <Screen>
        <StepHeader title={t('new_competition_title')} onBack={() => router.back()} safeTop />
        <View style={st.gateWrap}>
          <Feather name="shield" size={28} color={color.ink3} />
          <Text style={[st.gateTitle, { fontFamily: f.bodyBold }]}>{t('create_no_managed_community_title')}</Text>
          <Text style={[st.gateBody, { fontFamily: f.body }]}>{t('create_no_managed_community_body')}</Text>
        </View>
      </Screen>
    );
  }

  /* ---- step: format ---- */
  if (step === 'format') {
    return (
      <Screen>
        <StepHeader title={t('new_competition_title')} onBack={() => router.back()} safeTop />
        {FORMAT_FAMILIES.map((family) => (
          <View key={family.key} style={st.familyBlock}>
            <Text style={[st.familyTitle, { fontFamily: f.bodyBold }]}>{t(family.key)}</Text>
            <View style={st.grid}>
              {family.tiles.map((ft) => (
                <Pressable
                  key={ft.key}
                  style={[st.tile, shadow.card, ft.unavailable && st.tileDisabled]}
                  onPress={() => onPickFormat(ft)}
                  disabled={ft.unavailable}
                >
                  <Feather name={ft.icon} size={20} color={ft.unavailable ? color.ink3 : color.court} />
                  <Text numberOfLines={2} style={[st.tileLabel, { fontFamily: f.bodyBold }, ft.unavailable && st.tileLabelDisabled]}>{t(ft.key)}</Text>
                  <Text numberOfLines={2} style={[st.tileDesc, { fontFamily: f.body }]}>{t(ft.descKey)}</Text>
                  {ft.unavailable ? (
                    <View style={st.comingSoonBadge}>
                      <Text style={st.comingSoonText}>{t('coming_soon')}</Text>
                    </View>
                  ) : null}
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </Screen>
    );
  }

  if (!tile) { setStep('format'); return null; }

  /* ---- step: basics ---- */
  if (step === 'basics') {
    return (
      <Screen>
        <StepHeader title={t('create_step_basics')} onBack={() => goStep(-1)} right={<CloseBtn onPress={confirmDiscard} />} safeTop />
        <TextField label={t('competition_name_label')} value={name} onChangeText={(v) => { setName(v); setTouched(true); }} placeholder={t('competition_name_placeholder')} />

        <Text style={st.sectionLabel}>{t('sport_label')}</Text>
        <ChipRow>
          {SPORT_CONFIGS.map((s) => (
            <Chip key={s.id} label={t(s.nameKey)} active={sportId === s.id} onPress={() => { setSportId(s.id); applyTileDefaults(tile, s.id); }} />
          ))}
        </ChipRow>

        <Text style={st.sectionLabel}>{t('community_label')}</Text>
        <Text style={st.entriesHint}>{t('community_required_hint')}</Text>
        <ChipRow>
          {managed.map((c) => (
            <Chip key={c.id} label={c.name} active={communityId === c.id} onPress={() => setCommunityId(c.id)} />
          ))}
        </ChipRow>

        {tile.preset === 'mini' ? (
          <>
            <Text style={st.sectionLabel}>{t('charter_field_structure_type')}</Text>
            <ChipRow>
              <Chip label={t('charter_val_structure_type_bracket')} active={miniStructure === 'bracket'} onPress={() => setMiniStructure('bracket')} />
              <Chip label={t('charter_val_structure_type_pool')} active={miniStructure === 'pool'} onPress={() => setMiniStructure('pool')} />
            </ChipRow>
          </>
        ) : null}

        <TextField label={t('start_date_label')} value={startDate} onChangeText={setStartDate} placeholder={t('date_format_placeholder')} />
        <TextField label={t('venue_label')} value={venue} onChangeText={setVenue} placeholder={t('venue_placeholder')} />

        <Text style={st.sectionLabel}>{t('entries_label')}</Text>
        <View style={st.entryRow}>
          <Text style={[st.entryName, { fontFamily: f.bodyMed }]}>{user?.name}</Text>
          <Text style={st.entryYouTag}>{t('you_tag')}</Text>
        </View>
        {extraEntries.map((entry) => (
          <View key={entry.id} style={st.entryRow}>
            <Text numberOfLines={1} style={[st.entryName, { fontFamily: f.body }]}>{entry.name}</Text>
            <Pressable onPress={() => setExtraEntries((entries) => entries.filter((e) => e.id !== entry.id))} hitSlop={8}>
              <Feather name="x" size={16} color={color.ink3} />
            </Pressable>
          </View>
        ))}
        {showPicker ? (
          <UserSearchPicker onPick={onAddEntry} />
        ) : (
          <Pressable style={st.addEntryBtn} onPress={() => setShowPicker(true)} hitSlop={8}>
            <Feather name="plus" size={16} color={color.court} />
            <Text style={[st.addEntryText, { fontFamily: f.bodyMed }]}>{t('entries_add_placeholder')}</Text>
          </Pressable>
        )}

        <View style={{ marginTop: space.lg }}>
          <Btn label={t('create_step_rules')} kind={name.trim() && communityId ? 'court' : 'ghost'} onPress={() => name.trim() && communityId && goStep(1)} />
        </View>
      </Screen>
    );
  }

  /* ---- step: rules ---- */
  if (step === 'rules') {
    return (
      <Screen>
        <StepHeader title={t('create_step_rules')} onBack={() => goStep(-1)} right={<CloseBtn onPress={confirmDiscard} />} safeTop />
        {isPreset ? (
          <View style={st.presetBanner}>
            <Feather name="zap" size={16} color={color.court} />
            <Text style={[st.presetBannerText, { fontFamily: f.body }]}>
              {t(tile.preset === 'mini' ? 'preset_mini_banner' : 'preset_challenge_series_banner')}
            </Text>
          </View>
        ) : null}

        <ScoringFormatSection sportId={sportId} value={scoringFormatConfig} onChange={(patch) => setScoringFormatConfig((v) => ({ ...v, ...patch }))} />

        {!isPreset && effectiveFormatType === 'ladder' ? (
          <LadderRulesForm value={formatRulesConfig} onChange={(patch) => { setFormatRulesConfig((v) => ({ ...v, ...patch })); setTouched(true); }} />
        ) : null}
        {!isPreset && effectiveFormatType === 'bracket' ? (
          <BracketRulesForm value={formatRulesConfig} onChange={(patch) => { setFormatRulesConfig((v) => ({ ...v, ...patch })); setTouched(true); }} />
        ) : null}
        {!isPreset && effectiveFormatType === 'pool' ? (
          <PoolRulesForm value={formatRulesConfig} onChange={(patch) => { setFormatRulesConfig((v) => ({ ...v, ...patch })); setTouched(true); }} />
        ) : null}
        {!isPreset && effectiveFormatType === 'league' ? (
          <LeagueRulesForm value={formatRulesConfig} onChange={(patch) => { setFormatRulesConfig((v) => ({ ...v, ...patch })); setTouched(true); }} />
        ) : null}
        {!isPreset && effectiveFormatType === 'box' ? (
          <BoxLeagueRulesForm value={formatRulesConfig} onChange={(patch) => { setFormatRulesConfig((v) => ({ ...v, ...patch })); setTouched(true); }} entryCount={1 + extraEntries.length} />
        ) : null}
        {!isPreset && effectiveFormatType === 'team' ? (
          <TeamRulesForm value={formatRulesConfig} onChange={(patch) => { setFormatRulesConfig((v) => ({ ...v, ...patch })); setTouched(true); }} />
        ) : null}
        {effectiveFormatType === 'custom' ? (
          <CustomStageComposer stages={customStages} onChange={(s) => { setCustomStages(s); setTouched(true); }} sportId={sportId} />
        ) : null}

        <View style={{ marginTop: space.lg }}>
          <Btn label={t('create_step_registration')} onPress={() => goStep(1)} />
        </View>
      </Screen>
    );
  }

  /* ---- step: registration ---- */
  if (step === 'registration') {
    return (
      <Screen>
        <StepHeader title={t('create_step_registration')} onBack={() => goStep(-1)} right={<CloseBtn onPress={confirmDiscard} />} safeTop />
        <Text style={st.sectionLabel}>{t('registration_mode_label')}</Text>
        <ChipRow>
          <Chip label={t('reg_mode_open')} active={registration.mode === 'open'} onPress={() => setRegistration((r) => ({ ...r, mode: 'open' }))} />
          <Chip label={t('reg_mode_invite')} active={registration.mode === 'invite'} onPress={() => setRegistration((r) => ({ ...r, mode: 'invite' }))} />
          <Chip label={t('reg_mode_approval')} active={registration.mode === 'approval'} onPress={() => setRegistration((r) => ({ ...r, mode: 'approval' }))} />
        </ChipRow>
        <TextField label={t('capacity_label')} value={registration.capacity} onChangeText={(v) => setRegistration((r) => ({ ...r, capacity: v.replace(/[^0-9]/g, '') }))} placeholder={t('capacity_placeholder')} keyboardType="number-pad" />
        <View style={[st.entryRow, { marginTop: space.sm }]}>
          <Text style={[st.entryName, { fontFamily: f.bodyMed, flex: 1 }]}>{t('waitlist_label')}</Text>
          <Toggle value={registration.waitlist} onChange={(waitlist) => setRegistration((r) => ({ ...r, waitlist }))} />
        </View>
        <View style={{ marginTop: space.lg }}>
          <Btn label={t('create_step_review')} onPress={() => goStep(1)} />
        </View>
      </Screen>
    );
  }

  /* ---- step: review ---- */
  const changed = effectiveFormatType === 'custom' || isPreset ? [] : diffFromDefaults(formatRulesConfig, ruleDefaults);
  const defaultsCount = Math.max(0, Object.keys(ruleDefaults).filter((k) => k !== 'variant').length - changed.length);
  const communityName = managed.find((c) => c.id === communityId)?.name ?? '';

  return (
    <Screen>
      <StepHeader title={t('create_step_review')} onBack={() => goStep(-1)} right={<CloseBtn onPress={confirmDiscard} />} safeTop />
      <Card>
        <View style={{ padding: space.md, gap: space.sm }}>
          <Text style={[st.reviewTitle, { fontFamily: f.bodyBold }]}>{t('review_summary_title')}</Text>
          <ReviewRow label={t('competition_name_label')} value={name} />
          <ReviewRow label={t('sport_label')} value={t(SPORT_CONFIGS.find((s) => s.id === sportId)?.nameKey ?? sportId)} />
          <ReviewRow label={t('community_label')} value={communityName} />
          <ReviewRow label={t('new_competition_title')} value={t(tile.key)} />
          <ReviewRow label={t('entries_label')} value={fmtNum(1 + extraEntries.length)} />
        </View>
      </Card>

      {effectiveFormatType === 'custom' ? (
        <Card>
          <View style={{ padding: space.md, gap: space.sm }}>
            <Text style={[st.reviewTitle, { fontFamily: f.bodyBold }]}>{t('custom_stages_title')}</Text>
            {customStages.map((s, i) => <ReviewRow key={i} label={t('custom_stage_label', { n: i + 1 })} value={t(`fmt_engine_${s.type}`)} />)}
          </View>
        </Card>
      ) : !isPreset ? (
        <Card>
          <View style={{ padding: space.md, gap: space.sm }}>
            <Text style={[st.reviewTitle, { fontFamily: f.bodyBold }]}>{t('review_changed_title')}</Text>
            {changed.length === 0 ? (
              <Text style={st.reviewDefaultsLine}>{t('review_defaults_collapsed', { n: defaultsCount })}</Text>
            ) : (
              <>
                {changed.map((d) => (
                  <ReviewRow key={d.key} label={t(FIELD_LABEL_KEYS[d.key] ?? d.key)} value={formatDisplayValue(d.value)} />
                ))}
                {defaultsCount > 0 ? <Text style={st.reviewDefaultsLine}>{t('review_defaults_collapsed', { n: defaultsCount })}</Text> : null}
              </>
            )}
          </View>
        </Card>
      ) : null}

      {error ? <Text style={st.errorText}>{error}</Text> : null}
      <View style={{ marginTop: space.lg }}>
        <Btn label={submitting ? t('creating_ellipsis') : t('create_competition_btn')} kind={!submitting ? 'court' : 'ghost'} onPress={onCreate} />
      </View>
    </Screen>
  );
}

function CloseBtn({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} style={st.closeBtn}>
      <Feather name="x" size={20} color={color.ink} />
    </Pressable>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  const f = useFonts2();
  return (
    <View style={st.reviewRow}>
      <Text numberOfLines={1} style={[st.reviewLabel, { fontFamily: f.body }]}>{label}</Text>
      <Text numberOfLines={1} style={[st.reviewValue, { fontFamily: f.mono }]}>{value}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  familyBlock: { marginBottom: space.lg },
  familyTitle: { fontSize: 13.5, color: color.ink2, marginBottom: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: {
    width: '47%', backgroundColor: color.card, borderRadius: radius.card, padding: space.md,
    gap: 4, minHeight: 100, justifyContent: 'center',
  },
  tileLabel: { fontSize: 13, color: color.ink },
  tileDesc: { fontSize: 11, color: color.ink3, lineHeight: 15 },
  tileDisabled: { opacity: 0.55 },
  tileLabelDisabled: { color: color.ink2 },
  comingSoonBadge: {
    position: 'absolute', top: space.sm, end: space.sm,
    backgroundColor: color.paper, borderRadius: radius.tag, paddingVertical: 2, paddingHorizontal: 6,
  },
  comingSoonText: { fontSize: 9, color: color.ink3, textTransform: 'uppercase', letterSpacing: 0.4 },

  gateWrap: { alignItems: 'center', paddingHorizontal: space.lg, paddingTop: space.xxl, gap: space.md },
  gateTitle: { fontSize: 16, color: color.ink, textAlign: 'center' },
  gateBody: { fontSize: 13.5, color: color.ink2, textAlign: 'center', lineHeight: 19 },

  closeBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },

  sectionLabel: { fontSize: 13, color: color.ink2, marginTop: space.lg, marginBottom: space.sm },
  entriesHint: { fontSize: 12, color: color.ink3, marginBottom: space.sm, lineHeight: 17 },
  entryRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: color.card, borderRadius: radius.btn, borderWidth: 1, borderColor: color.line,
    paddingHorizontal: space.md, paddingVertical: 10, marginBottom: space.sm,
  },
  entryName: { fontSize: 13.5, color: color.ink },
  entryYouTag: { fontSize: 10.5, color: color.court, textTransform: 'uppercase', letterSpacing: 0.4 },
  addEntryBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm,
    minHeight: 44, borderRadius: radius.btn, borderWidth: 1, borderColor: color.line,
    paddingHorizontal: space.md, marginTop: space.sm,
  },
  addEntryText: { fontSize: 13.5, color: color.court },

  presetBanner: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: color.courtSoft,
    borderRadius: radius.card, padding: space.md, marginBottom: space.md,
  },
  presetBannerText: { fontSize: 12.5, color: color.court, flex: 1, lineHeight: 17 },

  reviewTitle: { fontSize: 13.5, color: color.ink },
  reviewRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  reviewLabel: { fontSize: 12.5, color: color.ink2, flex: 1 },
  reviewValue: { fontSize: 12.5, color: color.ink },
  reviewDefaultsLine: { fontSize: 11.5, color: color.ink3, marginTop: space.xs },

  errorText: { fontSize: 12.5, color: color.loss, marginTop: space.md },
});
