/**
 * Challenge flow — schedule step. Date/time/court picker with a conflict
 * guard against slots already booked (BUSY_SLOTS or your own schedule).
 */
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, Chip, useFonts2 } from '@/components/ui';
import { color, radius, space } from '@/theme/tokens';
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
  const hasConflict = useChatStore((s) => s.hasConflict);
  const opponent = conversation ? findOpponent(conversation.opponentId!) : undefined;

  const [dayOffset, setDayOffset] = useState<number | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [venueId, setVenueId] = useState<string | null>(null);
  const [court, setCourt] = useState<string | null>(null);

  const venue = VENUES.find((v) => v.id === venueId);
  const conflict = useMemo(() => {
    if (dayOffset == null || hour == null || !venueId || !court) return false;
    return hasConflict({ dayOffset, hour, venueId, court });
  }, [dayOffset, hour, venueId, court, hasConflict]);

  const ready = dayOffset != null && hour != null && venueId && court && !conflict;

  const onConfirm = () => {
    if (!ready || !conversationId) return;
    proposeSchedule(conversationId, { dayOffset: dayOffset!, hour: hour!, venueId: venueId!, court: court! });
    router.dismissTo({ pathname: '/chat/[id]', params: { id: conversationId } });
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

      {conflict ? (
        <View style={s.conflictBox}>
          <Feather name="alert-triangle" size={14} color={color.loss} />
          <Text style={[s.conflictText, { fontFamily: f.bodyMed }]}>{t('schedule_conflict')}</Text>
        </View>
      ) : null}

      <View style={{ marginTop: space.lg }}>
        <Btn label={t('confirm_schedule')} kind={ready ? 'court' : 'ghost'} onPress={onConfirm} />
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
  conflictBox: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    backgroundColor: color.lossSoft, borderRadius: radius.module, padding: space.md, marginTop: space.lg,
  },
  conflictText: { fontSize: 12.5, color: color.loss, flex: 1, lineHeight: 18 },
});
