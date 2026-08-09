/**
 * Event detail page — Rally UX/Product PRD §8 ("Every Event must have its
 * own dedicated Event Page"). `id` is the Event's own database id (unlike
 * the Match page, an Event always has one real row — no dual-backing
 * complexity to route around).
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, InaccessibleState, Screen, StepHeader, useFonts2 } from '@/components/ui';
import { ActivityEngagement } from '@/components/feed-cards';
import { VENUES } from '@/store/chat';
import { color, radius, space } from '@/theme/tokens';
import { fmtDate, fmtNum } from '@/i18n';
import { ApiError } from '@/api/errors';
import { EventDetail } from '@/api/types';
import { useEventDetailQuery, useRsvpMutation } from '@/queries/events';
import { useToastStore } from '@/store/toast';

function EventDetailBody({ event }: { event: EventDetail }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const rsvpMutation = useRsvpMutation(event.id);
  const [busy, setBusy] = useState(false);
  const start = new Date(event.startAt);
  const venueName = VENUES.find((v) => v.id === event.venueId)?.name ?? event.venueId ?? undefined;

  const setRsvp = async (status: 'going' | 'notGoing') => {
    setBusy(true);
    try {
      await rsvpMutation.mutateAsync(status);
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError) {
        useToastStore.getState().show(err.message, 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <Text style={[s.title, { fontFamily: f.display }]}>{event.title}</Text>
      <Text style={[s.communityName, { fontFamily: f.bodyMed }]}>{event.communityName}</Text>

      <View style={s.detailRow}>
        <Feather name="calendar" size={14} color={color.ink2} />
        <Text style={[s.detailText, { fontFamily: f.body }]}>
          {fmtDate(start, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}
        </Text>
      </View>
      {venueName ? (
        <View style={s.detailRow}>
          <Feather name="map-pin" size={14} color={color.ink2} />
          <Text style={[s.detailText, { fontFamily: f.body }]}>{venueName}{event.court ? ` · ${event.court}` : ''}</Text>
        </View>
      ) : null}
      <View style={s.detailRow}>
        <Feather name="users" size={14} color={color.ink2} />
        <Text style={[s.detailText, { fontFamily: f.body }]}>
          {event.capacity != null
            ? t('spots_filled', { filled: fmtNum(event.goingCount), total: fmtNum(event.capacity) })
            : t('going_count', { n: fmtNum(event.goingCount) })}
        </Text>
      </View>

      {event.description ? <Text style={[s.description, { fontFamily: f.body }]}>{event.description}</Text> : null}

      {event.myRsvp == null ? (
        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg }}>
          <View style={{ flex: 1 }}><Btn label={t('going')} kind="court" onPress={busy ? undefined : () => setRsvp('going')} /></View>
          <View style={{ flex: 1 }}><Btn label={t('not_going')} kind="ghost" onPress={busy ? undefined : () => setRsvp('notGoing')} /></View>
        </View>
      ) : (
        <Pressable
          onPress={busy ? undefined : () => setRsvp(event.myRsvp === 'going' ? 'notGoing' : 'going')}
          style={[s.strip, { marginTop: space.lg }]}
        >
          <View style={[s.pulse, { backgroundColor: event.myRsvp === 'going' ? color.win : color.ink3 }]} />
          <Text style={[s.stripText, { fontFamily: f.bodyMed }]}>
            {event.myRsvp === 'going' ? t('youre_in_event') : t('marked_out')}
          </Text>
        </Pressable>
      )}

      {event.activityId ? (
        <View style={s.engagementWrap}>
          <ActivityEngagement
            activityId={event.activityId}
            initialLikes={event.likesCount}
            initialComments={event.commentsCount}
            initialLikedByMe={event.likedByMe}
          />
        </View>
      ) : null}
    </View>
  );
}

export default function EventDetailScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error } = useEventDetailQuery(id);
  const inaccessible = error instanceof ApiError && (error.status === 403 || error.status === 404);

  return (
    <Screen>
      <StepHeader title={t('event_detail_title')} onBack={() => router.back()} safeTop />
      {inaccessible ? (
        <InaccessibleState title={t('event_inaccessible_title')} body={t('event_inaccessible_body')} />
      ) : data ? (
        <EventDetailBody event={data} />
      ) : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 19, color: color.ink },
  communityName: { fontSize: 13, color: color.court, marginTop: 4 },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.md },
  detailText: { fontSize: 13.5, color: color.ink2 },
  description: { fontSize: 13.5, color: color.ink, marginTop: space.md, lineHeight: 19 },
  strip: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    backgroundColor: color.card, borderWidth: 1, borderColor: color.line, borderRadius: radius.btn,
    paddingVertical: 12, paddingHorizontal: space.md,
  },
  pulse: { width: 8, height: 8, borderRadius: 4 },
  stripText: { fontSize: 13.5, color: color.ink },
  engagementWrap: { marginTop: space.lg, borderTopWidth: 1, borderTopColor: color.line, paddingTop: space.md },
});
