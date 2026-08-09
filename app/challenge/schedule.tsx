/**
 * Challenge flow — schedule step. Date/time/court picker.
 *
 * Stage 8 deliverable 1: real court/time conflict-check, replacing the
 * Stage 7.5 no-op (there was no real venue-booking-conflict endpoint to
 * check against then — see WIRING-PROGRESS.md). `GET /venues/:id/
 * availability?date=` now returns real busy slots derived from real
 * Fixture rows at that venue/day.
 *
 * Roadmap V2 follow-up — the venue picker now reads the real, crowdsourced
 * Venue directory (GET /venues) instead of a hardcoded 3-item mock list.
 * An inline "add a venue" form covers the (very likely, for a fresh
 * install) case where the directory is still empty.
 */
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, Chip, Skeleton, StepHeader, TextField, useFonts2 } from '@/components/ui';
import { color, space } from '@/theme/tokens';
import { fmtDate } from '@/i18n';
import { fetchVenueAvailability, findOpponent, slotDate, useChatStore } from '@/store/chat';
import { useCreateVenueMutation, useVenuesQuery } from '@/queries/venues';
import { VenueAvailability } from '@/api/types';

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
  const [availability, setAvailability] = useState<VenueAvailability | null>(null);
  const [addingVenue, setAddingVenue] = useState(false);
  const [newVenueName, setNewVenueName] = useState('');
  const [newVenueCity, setNewVenueCity] = useState('');
  const [newVenueCourt, setNewVenueCourt] = useState('');

  const { data: venues = [] } = useVenuesQuery();
  const createVenue = useCreateVenueMutation();

  const venue = venues.find((v) => v.id === venueId);
  const ready = dayOffset != null && hour != null && venueId && court && !submitting;

  const onSaveVenue = async () => {
    if (!newVenueName.trim() || !newVenueCourt.trim() || createVenue.isPending) return;
    try {
      const created = await createVenue.mutateAsync({
        name: newVenueName.trim(),
        city: newVenueCity.trim() || undefined,
        courts: [newVenueCourt.trim()],
      });
      setVenueId(created.id);
      setCourt(null);
      setAddingVenue(false);
      setNewVenueName('');
      setNewVenueCity('');
      setNewVenueCourt('');
    } catch {
      // network/validation errors are already toasted by the api client
    }
  };

  useEffect(() => {
    if (venueId == null || dayOffset == null) {
      setAvailability(null);
      return;
    }
    let cancelled = false;
    fetchVenueAvailability(venueId, dayOffset)
      .then((res) => { if (!cancelled) setAvailability(res); })
      .catch(() => { if (!cancelled) setAvailability(null); });
    return () => { cancelled = true; };
  }, [venueId, dayOffset]);

  const hasConflict = hour != null && court != null
    && (availability?.busy.some((b) => b.hour === hour && b.court === court) ?? false);

  const onConfirm = async () => {
    if (!ready || hasConflict || !conversationId) return;
    setSubmitting(true);
    try {
      await proposeSchedule(conversationId, { dayOffset: dayOffset!, hour: hour!, venueId: venueId!, court: court! });
      router.dismissTo({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch {
      // network/validation errors are already toasted by the api client
      setSubmitting(false);
    }
  };

  if (!conversation || !opponent) {
    return (
      <ScrollView style={s.sheet} contentContainerStyle={{ paddingBottom: space.xl }}>
        <StepHeader onBack={() => router.back()} safeTop />
        <Skeleton width="30%" height={12} style={{ marginBottom: space.sm }} />
        <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.lg }}>
          <Skeleton width={70} height={32} radius={16} />
          <Skeleton width={70} height={32} radius={16} />
          <Skeleton width={70} height={32} radius={16} />
        </View>
        <Skeleton width="30%" height={12} style={{ marginBottom: space.sm }} />
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Skeleton width={70} height={32} radius={16} />
          <Skeleton width={70} height={32} radius={16} />
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={s.sheet} contentContainerStyle={{ paddingBottom: space.xl }}>
      <StepHeader title={t('schedule_title', { name: opponent.name })} onBack={() => router.back()} safeTop />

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
      {venues.length === 0 && !addingVenue ? (
        <Text style={[s.emptyText, { fontFamily: f.body }]}>{t('venues_empty')}</Text>
      ) : null}
      <View style={s.chipWrap}>
        {venues.map((v) => (
          <Chip key={v.id} label={v.name} active={venueId === v.id}
            onPress={() => { setVenueId(v.id); setCourt(null); }} />
        ))}
        {!addingVenue ? (
          <Chip label={t('add_venue_btn')} onPress={() => setAddingVenue(true)} />
        ) : null}
      </View>

      {addingVenue ? (
        <View style={{ gap: space.sm, marginTop: space.sm }}>
          <TextField value={newVenueName} onChangeText={setNewVenueName} placeholder={t('add_venue_name_placeholder')} />
          <TextField value={newVenueCity} onChangeText={setNewVenueCity} placeholder={t('add_venue_city_placeholder')} />
          <TextField value={newVenueCourt} onChangeText={setNewVenueCourt} placeholder={t('add_venue_court_placeholder')} />
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Btn label={createVenue.isPending ? '…' : t('add_venue_save')} kind="court" onPress={createVenue.isPending ? undefined : onSaveVenue} />
            </View>
            <View style={{ flex: 1 }}>
              <Btn label={t('add_venue_cancel')} kind="ghost" onPress={() => setAddingVenue(false)} />
            </View>
          </View>
        </View>
      ) : null}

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

      {hasConflict ? (
        <Text style={[s.conflictText, { fontFamily: f.bodyMed }]}>{t('schedule_conflict')}</Text>
      ) : null}

      <View style={{ marginTop: space.lg }}>
        <Btn label={submitting ? '…' : t('confirm_schedule')} kind={ready && !hasConflict ? 'court' : 'ghost'} onPress={onConfirm} />
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg },
  label: { fontSize: 12.5, color: color.ink2, marginTop: space.md, marginBottom: space.sm },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  conflictText: { fontSize: 12.5, color: color.loss, marginTop: space.md },
  emptyText: { fontSize: 12.5, color: color.ink3, marginBottom: space.sm },
});
