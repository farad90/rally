/**
 * Challenge flow — schedule step. Date/time/court picker.
 *
 * Stage 7.5: dropped the client-side conflict guard that used to check
 * against a `BUSY_SLOTS` mock array. There's no real venue-booking-
 * conflict endpoint anywhere in the backend's API surface to check
 * against instead — this was demo data with no real counterpart, not a
 * feature to preserve a fake version of. Documented in WIRING-PROGRESS.md.
 */
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, Chip, useFonts2 } from '@/components/ui';
import { color, space } from '@/theme/tokens';
import { fmtDate } from '@/i18n';
import { VENUES, findOpponent, slotDate, useChatStore } from '@/store/chat';

const HOURS = [9, 11, 13, 15, 17, 18, 19, 20];
const DAY_OFFSETS = [0, 1, 2, 3, 4, 5, 6];

export default function ScheduleMatch() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const conversation = useChatStore((s) => s.conversations.find((c) => c.id === conversationId));
  const proposeSchedule = useChatStore((s) => s.proposeSchedule);
  const opponent = conversation ? findOpponent(conversation.opponentId!) : undefined;

  const [dayOffset, setDayOffset] = useState<number | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [venueId, setVenueId] = useState<string | null>(null);
  const [court, setCourt] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const venue = VENUES.find((v) => v.id === venueId);
  const ready = dayOffset != null && hour != null && venueId && court && !submitting;

  const onConfirm = async () => {
    if (!ready || !conversationId) return;
    setSubmitting(true);
    try {
      await proposeSchedule(conversationId, { dayOffset: dayOffset!, hour: hour!, venueId: venueId!, court: court! });
      router.dismissTo({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch {
      // network/validation errors are already toasted by the api client
      setSubmitting(false);
    }
  };

  if (!conversation || !opponent) return null;

  return (
    <ScrollView style={s.sheet} contentContainerStyle={{ paddingBottom: space.xl }}>
      <View style={s.handle} />
      <Text style={[s.title, { fontFamily: f.display }]}>{t('schedule_title', { name: opponent.name })}</Text>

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
        {VENUES.map((v) => (
          <Chip key={v.id} label={v.name} active={venueId === v.id}
            onPress={() => { setVenueId(v.id); setCourt(null); }} />
        ))}
      </View>

      {venue ? (
        <>
          <Text style={[s.label, { fontFamily: f.bodyMed }]}>{t('pick_court')}</Text>
          <View style={s.chipWrap}>
            {venue.courts.map((c) => (
              <Chip key={c} label={c} active={court === c} onPress={() => setCourt(c)} />
            ))}
          </View>
        </>
      ) : null}

      <View style={{ marginTop: space.lg }}>
        <Btn label={submitting ? '…' : t('confirm_schedule')} kind={ready ? 'court' : 'ghost'} onPress={onConfirm} />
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
});
