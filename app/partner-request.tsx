/**
 * Partner Finder — create flow (v2 doc §5: "Partner Finder lives in
 * Explore, create + browse"). All pickers, no free-text numerals.
 */
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, Chip, useFonts2 } from '@/components/ui';
import { color, radius, space } from '@/theme/tokens';
import { fmtDate, fmtNum } from '@/i18n';
import { SPORT_CONFIGS } from '@/components/explore';
import { MatchFormat, SportId } from '@/types/engine';
import { slotDate } from '@/store/chat';
import { useVenuesQuery } from '@/queries/venues';
import { useCreatePartnerRequestMutation } from '@/queries/partner-requests';

const LEVEL_SCALE = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7];
const DAY_OFFSETS = [0, 1, 2, 3, 4, 5, 6];
const HOURS = [9, 11, 13, 15, 17, 18, 19, 20];
const MAX_PLAYERS_NEEDED = 3;

export default function CreatePartnerRequest() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { data: venues = [] } = useVenuesQuery();
  const createPartnerRequest = useCreatePartnerRequestMutation();

  const [sport, setSport] = useState<SportId>('tennis');
  const [levelMin, setLevelMin] = useState(3);
  const [levelMax, setLevelMax] = useState(4.5);
  const [dayOffset, setDayOffset] = useState<number | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [venueId, setVenueId] = useState<string | null>(null);
  const [format, setFormat] = useState<MatchFormat>('doubles');
  const [playersNeeded, setPlayersNeeded] = useState(1);

  const ready = dayOffset != null && hour != null && venueId != null && levelMax >= levelMin && !createPartnerRequest.isPending;

  const onSubmit = async () => {
    if (!ready) return;
    try {
      await createPartnerRequest.mutateAsync({
        sportId: sport, levelMin, levelMax,
        scheduledAt: slotDate(dayOffset!, hour!).toISOString(),
        venueId: venueId!, format, playersNeeded,
      });
      router.dismissTo('/explore');
    } catch {
      // network/validation errors are already toasted by the api client
    }
  };

  return (
    <ScrollView style={s.sheet} contentContainerStyle={{ paddingBottom: space.xl }}>
      <View style={s.handle} />
      <Text style={[s.title, { fontFamily: f.display }]}>{t('create_partner_request')}</Text>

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

      <Text style={[s.label, { fontFamily: f.bodyMed }]}>{t('pick_venue')}</Text>
      <View style={s.chipWrap}>
        {venues.map((v) => (
          <Chip key={v.id} label={v.name} active={venueId === v.id} onPress={() => setVenueId(v.id)} />
        ))}
      </View>

      <Text style={[s.label, { fontFamily: f.bodyMed }]}>{t('format_label')}</Text>
      <View style={s.chipWrap}>
        <Chip label={t('format_singles')} active={format === 'singles'} onPress={() => { setFormat('singles'); setPlayersNeeded(1); }} />
        <Chip label={t('format_doubles')} active={format === 'doubles'} onPress={() => setFormat('doubles')} />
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
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: color.line, alignSelf: 'center', marginBottom: space.md },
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
});
