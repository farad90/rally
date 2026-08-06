/**
 * Partner Finder — create flow (v2 doc §5: "Partner Finder lives in
 * Explore, create + browse"). All pickers, no free-text numerals.
 *
 * Player Connection & Game Discovery v1 §9.1 extends this with a purpose
 * chip row, a mixed-doubles format option, and the "already have a court?"
 * venue/city radio choice — reusing the same curated city list + freehand-
 * entry pattern already established for onboarding's city step
 * (app/(onboarding)/city.tsx), for the same "consistent spelling matters
 * for the city-string matching strategy" reason.
 */
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, Chip, SheetHandle, TextField, useFonts2 } from '@/components/ui';
import { color, radius, shadow, space } from '@/theme/tokens';
import { currentLocale, fmtDate, fmtNum } from '@/i18n';
import { SPORT_CONFIGS } from '@/components/explore';
import { CITIES } from '@/data/cities';
import { MatchFormat, SportId } from '@/types/engine';
import { slotDate } from '@/store/chat';
import { useVenuesQuery } from '@/queries/venues';
import { useCreatePartnerRequestMutation } from '@/queries/partner-requests';
import { PartnerRequestPurpose } from '@/api/types';

const LEVEL_SCALE = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7];
const DAY_OFFSETS = [0, 1, 2, 3, 4, 5, 6];
const HOURS = [9, 11, 13, 15, 17, 18, 19, 20];
const MAX_PLAYERS_NEEDED = 3;
const PURPOSES: PartnerRequestPurpose[] = ['match', 'practiceRally', 'friendlyGame', 'training'];
const PURPOSE_LABEL_KEY: Record<PartnerRequestPurpose, string> = {
  match: 'purpose_match', practiceRally: 'purpose_practice_rally',
  friendlyGame: 'purpose_friendly_game', training: 'purpose_training',
};
// v1 format extends the existing 2-value set with mixedDoubles — see
// PartnerRequest's own schema comment for why this stays a plain string,
// no backend enum.
type PartnerFormat = MatchFormat | 'mixedDoubles';
const FORMAT_LABEL_KEY: Record<PartnerFormat, string> = {
  singles: 'format_singles', doubles: 'format_doubles', mixedDoubles: 'format_mixed_doubles',
};

function normalizeCity(v: string): string {
  return v.trim().replace(/\s+/g, ' ');
}

export default function CreatePartnerRequest() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { data: venues = [] } = useVenuesQuery();
  const createPartnerRequest = useCreatePartnerRequestMutation();
  const tag = currentLocale().tag;

  const [sport, setSport] = useState<SportId>('tennis');
  const [purpose, setPurpose] = useState<PartnerRequestPurpose>('match');
  const [levelMin, setLevelMin] = useState(3);
  const [levelMax, setLevelMax] = useState(4.5);
  const [dayOffset, setDayOffset] = useState<number | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [hasCourt, setHasCourt] = useState<boolean | null>(null);
  const [venueId, setVenueId] = useState<string | null>(null);
  const [city, setCity] = useState('');
  const [showCitySuggestions, setShowCitySuggestions] = useState(false);
  const [format, setFormat] = useState<PartnerFormat>('doubles');
  const [playersNeeded, setPlayersNeeded] = useState(1);

  const locationReady = hasCourt === true ? venueId != null : hasCourt === false ? city.trim().length > 0 : false;
  const ready = dayOffset != null && hour != null && locationReady && levelMax >= levelMin && !createPartnerRequest.isPending;

  const citySuggestions = showCitySuggestions && city.trim().length >= 1
    ? CITIES.filter((c) => c.toLocaleLowerCase(tag).includes(city.trim().toLocaleLowerCase(tag)) && c !== city.trim()).slice(0, 6)
    : [];

  const onSubmit = async () => {
    if (!ready) return;
    try {
      await createPartnerRequest.mutateAsync({
        sportId: sport, purpose, levelMin, levelMax,
        scheduledAt: slotDate(dayOffset!, hour!).toISOString(),
        venueId: hasCourt === true ? venueId! : undefined,
        city: hasCourt === false ? normalizeCity(city) : undefined,
        format, playersNeeded,
      });
      router.dismissTo('/explore');
    } catch {
      // network/validation errors are already toasted by the api client
    }
  };

  return (
    <ScrollView style={s.sheet} contentContainerStyle={{ paddingBottom: space.xl }}>
      <SheetHandle />
      <Text style={[s.title, { fontFamily: f.display }]}>{t('create_partner_request')}</Text>

      <Text style={[s.label, { fontFamily: f.bodyMed }]}>{t('purpose_label')}</Text>
      <View style={s.chipWrap}>
        {PURPOSES.map((p) => (
          <Chip key={p} label={t(PURPOSE_LABEL_KEY[p])} active={purpose === p} onPress={() => setPurpose(p)} />
        ))}
      </View>

      <Text style={[s.label, { fontFamily: f.bodyMed }]}>{t('filter_sport')}</Text>
      <View style={s.chipWrap}>
        {SPORT_CONFIGS.map((sc) => (
          <Chip key={sc.id} label={t(sc.nameKey)} active={sport === sc.id} onPress={() => setSport(sc.id)} />
        ))}
      </View>

      <Text style={[s.label, { fontFamily: f.bodyMed }]}>{t('level_min_label')}</Text>
      <View style={s.chipWrap}>
        {LEVEL_SCALE.map((lvl) => (
          <Chip key={lvl} label={fmtNum(lvl, { minimumFractionDigits: 1 })} active={levelMin === lvl}
            onPress={() => { setLevelMin(lvl); if (levelMax < lvl) setLevelMax(lvl); }} />
        ))}
      </View>

      <Text style={[s.label, { fontFamily: f.bodyMed }]}>{t('level_max_label')}</Text>
      <View style={s.chipWrap}>
        {LEVEL_SCALE.filter((lvl) => lvl >= levelMin).map((lvl) => (
          <Chip key={lvl} label={fmtNum(lvl, { minimumFractionDigits: 1 })} active={levelMax === lvl} onPress={() => setLevelMax(lvl)} />
        ))}
      </View>

      <Text style={[s.label, { fontFamily: f.bodyMed }]}>{t('pick_day')}</Text>
      <View style={s.chipWrap}>
        {DAY_OFFSETS.map((d) => (
          <Chip key={d} label={fmtDate(slotDate(d, 12), { weekday: 'short', day: 'numeric' })}
            active={dayOffset === d} onPress={() => setDayOffset(d)} />
        ))}
      </View>

      <Text style={[s.label, { fontFamily: f.bodyMed }]}>{t('pick_time')}</Text>
      <View style={s.chipWrap}>
        {HOURS.map((h) => (
          <Chip key={h} label={fmtDate(slotDate(0, h), { hour: '2-digit', minute: '2-digit', hour12: false })}
            active={hour === h} onPress={() => setHour(h)} />
        ))}
      </View>

      <Text style={[s.label, { fontFamily: f.bodyMed }]}>{t('has_court_label')}</Text>
      <View style={s.chipWrap}>
        <Chip label={t('has_court_yes')} active={hasCourt === true} onPress={() => setHasCourt(true)} />
        <Chip label={t('has_court_no')} active={hasCourt === false} onPress={() => setHasCourt(false)} />
      </View>

      {hasCourt === true ? (
        <>
          <Text style={[s.label, { fontFamily: f.bodyMed }]}>{t('pick_venue')}</Text>
          <View style={s.chipWrap}>
            {venues.map((v) => (
              <Chip key={v.id} label={v.name} active={venueId === v.id} onPress={() => setVenueId(v.id)} />
            ))}
          </View>
        </>
      ) : null}

      {hasCourt === false ? (
        <>
          <Text style={[s.label, { fontFamily: f.bodyMed }]}>{t('city_label')}</Text>
          <TextField
            value={city}
            onChangeText={(v) => { setCity(v); setShowCitySuggestions(true); }}
            placeholder={t('onboarding_city_placeholder')}
          />
          {citySuggestions.length > 0 ? (
            <View style={[s.suggestBox, shadow.card]}>
              {citySuggestions.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => { setCity(c); setShowCitySuggestions(false); }}
                  style={s.suggestRow}
                  accessibilityRole="button"
                  accessibilityLabel={c}
                >
                  <Text style={{ fontSize: 14, color: color.ink, fontFamily: f.body }}>{c}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </>
      ) : null}

      <Text style={[s.label, { fontFamily: f.bodyMed }]}>{t('format_label')}</Text>
      <View style={s.chipWrap}>
        <Chip label={t('format_singles')} active={format === 'singles'} onPress={() => { setFormat('singles'); setPlayersNeeded(1); }} />
        <Chip label={t('format_doubles')} active={format === 'doubles'} onPress={() => setFormat('doubles')} />
        <Chip label={t('format_mixed_doubles')} active={format === 'mixedDoubles'} onPress={() => setFormat('mixedDoubles')} />
      </View>

      <Text style={[s.label, { fontFamily: f.bodyMed }]}>{t('players_needed_field')}</Text>
      <View style={s.stepperRow}>
        <Pressable
          style={[s.stepperBtn, playersNeeded <= 1 && s.stepperBtnDisabled]}
          onPress={() => setPlayersNeeded((n) => Math.max(1, n - 1))}
          disabled={playersNeeded <= 1}
        >
          <Feather name="minus" size={16} color={playersNeeded <= 1 ? color.ink3 : color.ink} />
        </Pressable>
        <Text style={s.stepperNum}>{fmtNum(playersNeeded)}</Text>
        <Pressable
          style={[s.stepperBtn, (playersNeeded >= MAX_PLAYERS_NEEDED || format === 'singles') && s.stepperBtnDisabled]}
          onPress={() => setPlayersNeeded((n) => Math.min(MAX_PLAYERS_NEEDED, n + 1))}
          disabled={playersNeeded >= MAX_PLAYERS_NEEDED || format === 'singles'}
        >
          <Feather name="plus" size={16} color={(playersNeeded >= MAX_PLAYERS_NEEDED || format === 'singles') ? color.ink3 : color.ink} />
        </Pressable>
      </View>

      <View style={{ marginTop: space.lg }}>
        <Btn label={createPartnerRequest.isPending ? '…' : t('post_request_btn')} kind={ready ? 'court' : 'ghost'} onPress={onSubmit} />
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg, paddingTop: space.sm },
  title: { fontSize: 18, color: color.ink, marginBottom: space.md },
  label: { fontSize: 12.5, color: color.ink2, marginTop: space.md, marginBottom: space.sm },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stepperBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: color.card,
    borderWidth: 1, borderColor: color.line, alignItems: 'center', justifyContent: 'center',
  },
  stepperBtnDisabled: { opacity: 0.5 },
  stepperNum: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 16, color: color.ink, minWidth: 24, textAlign: 'center' },
  suggestBox: { marginTop: space.xs, backgroundColor: color.card, borderRadius: radius.card, overflow: 'hidden' },
  suggestRow: { paddingVertical: 12, paddingHorizontal: space.md, borderBottomWidth: 1, borderBottomColor: color.line },
});
