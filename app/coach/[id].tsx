/**
 * Coach detail — the "coach facet" a Coaches search result / shelf card
 * links to (docs/rally-coach-architecture-v2.1.md §2). This app has no
 * generic other-person profile route yet (Me tab only renders your own
 * profile), so this is a dedicated read-only view rather than a facet
 * on the existing profile screen — see FRONTEND-DONE.md.
 * Reserved fields (rating, reviewCount, availability, studentCountPublic)
 * are intentionally never rendered here.
 *
 * Stage 7.5 deliverable 5d: "Request to train" (Coach doc §5) now calls
 * the real `POST /relationships/coaching` — genuinely new, no frontend UI
 * for it existed anywhere before (BACKEND-PROGRESS.md's own Phase 6 note:
 * "training_request is additive, no frontend UI for it yet"). The backend
 * auto-provisions the dm + `training_request` message server-side, so a
 * successful request just needs to open that conversation — refetches
 * the conversation list and finds it by this coach's id.
 *
 * B8 (Roadmap V2): the coach id here is now a real user id — fetched via
 * `fetchCoachDetail` (api/src/coach/, `GET /coaches/:userId`) instead of
 * the old `COACHES` mock array. Both "Contact" and "Request to train"
 * therefore now hit real, working endpoints.
 */
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Avatar, Btn, RoleChip, Skeleton, StepHeader, useFonts2 } from '@/components/ui';
import { SPORT_CONFIGS } from '@/components/explore';
import { color, radius, space } from '@/theme/tokens';
import { fmtNum, LOCALES } from '@/i18n';
import { LanguageCode } from '@/types/engine';
import { CoachDirectoryEntry } from '@/api/types';
import { fetchCoachDetail } from '@/store/coach';
import { useChatStore } from '@/store/chat';
import { useAuthStore } from '@/store/auth';
import { useRequestCoachingMutation } from '@/queries/social';

export default function CoachDetail() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const myId = useAuthStore((s) => s.user?.id);
  const openOrCreateDm = useChatStore((s) => s.openOrCreateDm);
  const fetchConversations = useChatStore((s) => s.fetchConversations);
  const requestCoachingMutation = useRequestCoachingMutation();
  const [requesting, setRequesting] = useState(false);
  const [coach, setCoach] = useState<CoachDirectoryEntry | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!id) return;
    fetchCoachDetail(id).then(setCoach).catch(() => setCoach(null)).finally(() => setLoaded(true));
  }, [id]);

  if (!loaded) return (
    <View style={s.sheet}>
      <StepHeader onBack={() => router.back()} safeTop />
      <View style={s.header}>
        <Skeleton width={72} height={72} radius={36} />
        <View style={{ flex: 1, gap: space.xs }}>
          <Skeleton width="60%" height={18} />
          <Skeleton width="40%" height={13} />
        </View>
      </View>
      <Skeleton width="100%" height={60} style={{ marginBottom: space.md }} />
      <Skeleton width="100%" height={44} />
    </View>
  );
  if (!coach) return (
    <View style={s.sheet}>
      <StepHeader onBack={() => router.back()} safeTop />
      <Text style={[s.name, { fontFamily: f.body }]}>{t('coach_not_found')}</Text>
    </View>
  );

  const onContact = async () => {
    try {
      const conversationId = await openOrCreateDm({ id: coach.id, name: coach.name, initials: coach.initials, tone: coach.tone, avatarUrl: coach.avatarUrl });
      router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch {
      // network/validation errors are already toasted by the api client
    }
  };

  const onRequestTraining = async () => {
    if (!myId || requesting) return;
    setRequesting(true);
    try {
      await requestCoachingMutation.mutateAsync({ coachUserId: coach.id, studentUserId: myId });
      await fetchConversations();
      const dm = useChatStore.getState().conversations.find((c) => c.type === 'dm' && c.opponentId === coach.id);
      if (dm) router.push({ pathname: '/chat/[id]', params: { id: dm.id } });
    } catch {
      // network/validation errors are already toasted by the api client
    } finally {
      setRequesting(false);
    }
  };

  return (
    <ScrollView style={s.sheet} contentContainerStyle={{ paddingBottom: space.xl }}>
      <StepHeader onBack={() => router.back()} safeTop />

      <View style={s.header}>
        <Avatar initials={coach.initials} tone={coach.tone} size={72} photoUrl={coach.avatarUrl} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text numberOfLines={1} style={[s.name, { fontFamily: f.display }]}>{coach.name}</Text>
            <RoleChip kind="coach" />
          </View>
          <Text style={[s.city, { fontFamily: f.body }]}>{coach.city}</Text>
        </View>
      </View>

      <Text style={[s.bio, { fontFamily: f.body }]}>{coach.bio}</Text>

      <Text style={[s.sectionLabel, { fontFamily: f.bodyBold }]}>{t('coaching_label')}</Text>
      <View style={s.sportsRow}>
        {coach.sportsCoached.map((sc) => (
          <View key={sc.sport} style={s.sportChip}>
            <Text style={[s.sportChipLabel, { fontFamily: f.bodyMed }]}>{t(SPORT_CONFIGS.find((c) => c.id === sc.sport)!.nameKey)}</Text>
            <Text style={s.sportChipLevel}>{fmtNum(sc.level, { minimumFractionDigits: 1 })}</Text>
          </View>
        ))}
      </View>

      <View style={s.metaRow}>
        <View style={s.metaItem}>
          <Feather name="award" size={13} color={color.ink2} />
          <Text style={[s.metaText, { fontFamily: f.body }]}>{t('experience_years', { n: fmtNum(coach.experienceYears) })}</Text>
        </View>
        <View style={s.metaItem}>
          <Feather name="globe" size={13} color={color.ink2} />
          <Text style={[s.metaText, { fontFamily: f.body }]}>
            {coach.languages.map((l) => LOCALES[l as LanguageCode].label).join(' · ')}
          </Text>
        </View>
      </View>
      <View style={s.metaItem}>
        <Feather name="map-pin" size={13} color={color.ink2} />
        <Text style={[s.metaText, { fontFamily: f.body }]}>{coach.venues.join(' · ')}</Text>
      </View>

      {coach.certificationOnFile ? (
        <View style={s.certRow}>
          <Feather name="check" size={13} color={color.court} />
          <Text style={[s.certText, { fontFamily: f.bodyMed }]}>{t('certificate_on_file')}</Text>
        </View>
      ) : null}

      <View style={{ marginTop: space.lg, gap: space.sm }}>
        <Btn label={requesting ? '…' : t('request_training_btn')} kind="court" onPress={requesting ? undefined : onRequestTraining} />
        <Btn label={t('contact_btn')} kind="ghost" onPress={onContact} />
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: color.paper, paddingHorizontal: space.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md },
  name: { fontSize: 19, color: color.ink },
  city: { fontSize: 13, color: color.ink2, marginTop: 2 },
  bio: { fontSize: 13.5, color: color.ink, lineHeight: 20, marginBottom: space.md },
  sectionLabel: { fontSize: 12, color: color.ink2, marginBottom: space.sm },
  sportsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.md },
  sportChip: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: color.courtSoft, borderRadius: radius.chip, paddingVertical: 7, paddingHorizontal: 12,
  },
  sportChipLabel: { fontSize: 12.5, color: color.court },
  sportChipLevel: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 12, color: color.court },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, marginBottom: space.sm },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: space.sm },
  metaText: { fontSize: 12.5, color: color.ink2 },
  certRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.xs },
  certText: { fontSize: 12.5, color: color.ink2 },
});
