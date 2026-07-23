/**
 * New competition — Stage 7.5 deliverable 4c. Two steps: pick a format
 * (18-tile catalog per BACKEND-DONE.md's "Format coverage" table — only
 * the 4 fully-built-and-tested formats are enabled; the other 11 read
 * directly off that same coverage list so this gate can't silently drift
 * from what `resolveFormatRulesConfig()` actually supports), then name +
 * sport + entries, submitted with the resolved DEFAULT rules preset — no
 * rules-editing UI this stage (a distinct, large feature of its own; see
 * WIRING-PROGRESS.md for the scope call).
 *
 * Stage 8 deliverable 6 — entries now use the real GET /users/search
 * (deliverable 1) via the shared UserSearchPicker, closing the "paste a
 * raw user id" gap WIRING-PROGRESS.md/APP-BACKEND-WIRED.md flagged.
 * Competition entries are still fixed at creation time — no join-after
 * flow exists on the backend — so the organizer is always entry #1 and
 * every additional entry is picked by name here, not added later.
 */
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, Chip, ChipRow, Screen, StepHeader, TextField, UserSearchPicker, useFonts2 } from '@/components/ui';
import { SPORT_CONFIGS } from '@/components/explore';
import { useAuthStore } from '@/store/auth';
import { useCompetitionsStore } from '@/store/competitions';
import { ApiError } from '@/api/errors';
import { FormatType, SportId, UserSearchResult } from '@/api/types';
import { color, radius, shadow, space } from '@/theme/tokens';

/* ------------------------------------------------------------------ */
/* Format catalog — mirrors BACKEND-DONE.md's "Format coverage" table    */
/* exactly. Only these 4 map to a real {formatType, variant} the backend */
/* actually seeds correctly end to end; every other entry is `target:    */
/* null` on purpose — the catalog itself is the single source of truth  */
/* for what's enabled, not a per-screen guess.                          */
/* ------------------------------------------------------------------ */
interface FormatTile {
  key: string;
  icon: keyof typeof Feather.glyphMap;
  target: { formatType: FormatType; variant?: string } | null;
}
const FORMAT_CATALOG: FormatTile[] = [
  { key: 'format_ladder', icon: 'trending-up', target: { formatType: 'ladder' } },
  { key: 'format_single_elim', icon: 'git-merge', target: { formatType: 'bracket', variant: 'single' } },
  { key: 'format_round_robin', icon: 'repeat', target: { formatType: 'pool', variant: 'roundRobin' } },
  { key: 'format_group_knockout', icon: 'layers', target: { formatType: 'pool', variant: 'groupKnockout' } },
  { key: 'format_double_elim', icon: 'git-merge', target: null },
  { key: 'format_compass', icon: 'compass', target: null },
  { key: 'format_consolation', icon: 'shuffle', target: null },
  { key: 'format_feed_in', icon: 'corner-down-right', target: null },
  { key: 'format_swiss', icon: 'shuffle', target: null },
  { key: 'format_league', icon: 'calendar', target: null },
  { key: 'format_box_league', icon: 'grid', target: null },
  { key: 'format_team', icon: 'users', target: null },
  { key: 'format_mini_tournament', icon: 'award', target: null },
  { key: 'format_challenge_series', icon: 'zap', target: null },
  { key: 'format_custom', icon: 'sliders', target: null },
];

type Step = 'format' | 'details';

export default function NewCompetition() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const createCompetition = useCompetitionsStore((s) => s.createCompetition);

  const [step, setStep] = useState<Step>('format');
  const [selectedTile, setSelectedTile] = useState<FormatTile | null>(null);
  const target = selectedTile?.target ?? null;
  const [name, setName] = useState('');
  const [sportId, setSportId] = useState<SportId>('tennis');
  const [extraEntries, setExtraEntries] = useState<UserSearchResult[]>([]);
  const [showPicker, setShowPicker] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const onPickFormat = (tile: FormatTile) => {
    if (!tile.target) return;
    setSelectedTile(tile);
    setStep('details');
  };

  const onAddEntry = (picked: UserSearchResult) => {
    if (picked.id === user?.id || extraEntries.some((e) => e.id === picked.id)) return;
    setExtraEntries((entries) => [...entries, picked]);
    setShowPicker(false);
  };

  const onCreate = async () => {
    if (!target || !user || !name.trim() || submitting) return;
    setSubmitting(true);
    setError(undefined);
    try {
      const entries = [
        { type: 'player' as const, memberUserIds: [user.id], name: user.name },
        ...extraEntries.map((u) => ({ type: 'player' as const, memberUserIds: [u.id], name: u.name })),
      ];
      await createCompetition({
        sportId,
        name: name.trim(),
        formatType: target.formatType,
        entries,
        ...(target.variant ? { formatRulesConfig: { variant: target.variant } } : {}),
      });
      await useCompetitionsStore.getState().fetchMine();
      router.dismissTo({ pathname: '/(tabs)/competitions' });
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError) setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 'format') {
    return (
      <Screen>
        <StepHeader title={t('new_competition_title')} onBack={() => router.back()} safeTop />
        <View style={st.grid}>
          {FORMAT_CATALOG.map((tile) => (
            <Pressable
              key={tile.key}
              style={[st.tile, shadow.card, !tile.target && st.tileDisabled]}
              onPress={() => onPickFormat(tile)}
              disabled={!tile.target}
            >
              <Feather name={tile.icon} size={20} color={tile.target ? color.court : color.ink3} />
              <Text numberOfLines={2} style={[st.tileLabel, { fontFamily: f.bodyBold }, !tile.target && st.tileLabelDisabled]}>
                {t(tile.key)}
              </Text>
              {!tile.target ? (
                <View style={st.comingSoonBadge}>
                  <Text style={st.comingSoonText}>{t('coming_soon')}</Text>
                </View>
              ) : null}
            </Pressable>
          ))}
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <StepHeader title={t(selectedTile?.key ?? 'new_competition_title')} onBack={() => setStep('format')} safeTop />

      <TextField label={t('competition_name_label')} value={name} onChangeText={setName} placeholder={t('competition_name_placeholder')} />

      <Text style={st.sectionLabel}>{t('sport_label')}</Text>
      <ChipRow>
        {SPORT_CONFIGS.map((s) => (
          <Chip key={s.id} label={t(s.nameKey)} active={sportId === s.id} onPress={() => setSportId(s.id)} />
        ))}
      </ChipRow>

      <Text style={st.sectionLabel}>{t('entries_label')}</Text>
      <Text style={st.entriesHint}>{t('entries_hint')}</Text>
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

      {error ? <Text style={st.errorText}>{error}</Text> : null}

      <View style={{ marginTop: space.lg }}>
        <Btn
          label={submitting ? '…' : t('create_competition_btn')}
          kind={name.trim() && !submitting ? 'court' : 'ghost'}
          onPress={() => {
            if (extraEntries.length === 0) {
              Alert.alert(t('entries_solo_confirm_title'), t('entries_solo_confirm_body'), [
                { text: t('danger_cancel'), style: 'cancel' },
                { text: t('create_competition_btn'), onPress: onCreate },
              ]);
            } else {
              onCreate();
            }
          }}
        />
      </View>
    </Screen>
  );
}

const st = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
  tile: {
    width: '47%', backgroundColor: color.card, borderRadius: radius.card, padding: space.md,
    gap: space.sm, minHeight: 92, justifyContent: 'center',
  },
  tileDisabled: { opacity: 0.55 },
  tileLabel: { fontSize: 13, color: color.ink },
  tileLabelDisabled: { color: color.ink2 },
  comingSoonBadge: {
    position: 'absolute', top: space.sm, end: space.sm,
    backgroundColor: color.paper, borderRadius: radius.tag, paddingVertical: 2, paddingHorizontal: 6,
  },
  comingSoonText: { fontSize: 9, color: color.ink3, textTransform: 'uppercase', letterSpacing: 0.4 },

  sectionLabel: { fontSize: 13, color: color.ink2, marginTop: space.lg, marginBottom: space.sm },
  entriesHint: { fontSize: 12, color: color.ink3, marginBottom: space.sm, lineHeight: 17 },
  entryRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: color.card, borderRadius: radius.btn, borderWidth: 1, borderColor: color.line,
    paddingHorizontal: space.md, paddingVertical: 10, marginBottom: space.sm,
  },
  entryName: { fontSize: 13.5, color: color.ink, flex: 1 },
  entryYouTag: { fontSize: 10.5, color: color.court, textTransform: 'uppercase', letterSpacing: 0.4 },
  addEntryBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm,
    minHeight: 44, borderRadius: radius.btn, borderWidth: 1, borderColor: color.line,
    paddingHorizontal: space.md, marginTop: space.sm,
  },
  addEntryText: { fontSize: 13.5, color: color.court },
  errorText: { fontSize: 12.5, color: color.loss, marginTop: space.md },
});
