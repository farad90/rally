/**
 * Rally profile — Me tab identity, v2 IA (v2 doc §5.1: Me is the
 * public-facing profile; role switching moved to the Account sheet
 * opened from the TopBar avatar, see app/account.tsx). Hero (cover,
 * avatar, bio, sport chips, socials), 4-stat grid, achievements rail,
 * week strip. Name/city/bio/sports come from the onboarded session
 * (Stage 6 — src/store/auth.ts). The 4-stat grid and achievements rail
 * (Roadmap V2 follow-up) now read GET /me/stats — real Fixture/Result/
 * StandingEntry aggregates, no longer the old hardcoded STATS/ACHIEVEMENTS
 * constants. The week strip below is still a mock placeholder (no
 * per-day activity-log endpoint exists yet). The language switcher moved
 * to app/settings/language.tsx (Stage 6).
 */
import React, { useEffect, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather, FontAwesome } from '@expo/vector-icons';
import { Avatar, Btn, Card, Chip, SegmentedControl, TextField, useFonts2 } from '@/components/ui';
import { NumberRow, MultiSelectRow, ToggleRow } from '@/components/competition-forms';
import { SPORT_CONFIGS } from '@/components/explore';
import { color, radius, shadow, space } from '@/theme/tokens';
import { fmtDate, fmtNum, LOCALES } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import { useCoachStore } from '@/store/coach';
import { useMyStatsQuery } from '@/queries/stats';
import { useReviewAggregateQuery } from '@/queries/reviews';
import { MyStatsAchievements } from '@/api/types';
import { LanguageCode, SportId } from '@/types/engine';

interface SportLevel { sport: SportId; level: number; }

interface Achievement { id: keyof MyStatsAchievements; icon: keyof typeof Feather.glyphMap; labelKey: string; }
const ACHIEVEMENTS: Achievement[] = [
  { id: 'streak', icon: 'zap', labelKey: 'ach_streak' },
  { id: 'champion', icon: 'award', labelKey: 'ach_champion' },
  { id: 'century', icon: 'flag', labelKey: 'ach_century' },
  { id: 'earlyBird', icon: 'sunrise', labelKey: 'ach_early_bird' },
  { id: 'social', icon: 'users', labelKey: 'ach_social' },
  { id: 'fairplay', icon: 'heart', labelKey: 'ach_fairplay' },
];

/** Days with logged/scheduled activity, as an offset from the week's Monday. */
const WEEK_ACTIVITY = new Set([1, 3, 5]);

function getWeekDates(): Date[] {
  const today = new Date();
  const day = (today.getDay() + 6) % 7; // 0 = Monday
  const monday = new Date(today);
  monday.setDate(today.getDate() - day);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
}

/* ------------------------------------------------------------------ */
/* Cover with court-line pattern                                       */
/* ------------------------------------------------------------------ */
function Cover({ photoUrl }: { photoUrl?: string | null }) {
  // Same `failedUrl`-tracks-the-specific-URL pattern as ui.tsx's Avatar —
  // a broken/unreachable cover URL falls back to the court-pattern
  // placeholder instead of rendering nothing, and a later successful
  // re-upload (a genuinely new URL every time) isn't stuck behind it.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (photoUrl && photoUrl !== failedUrl) {
    return (
      <Image
        source={{ uri: photoUrl }}
        style={st.cover}
        onError={() => setFailedUrl(photoUrl)}
      />
    );
  }
  return (
    <View style={st.cover}>
      <View style={st.coverRing} />
      <View style={st.coverBaseline} />
      <View style={st.coverCenterline} />
      <View style={st.coverServiceBox} />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Sport chips                                                         */
/* ------------------------------------------------------------------ */
function SportChip({ item }: { item: SportLevel }) {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <View style={st.sportChip}>
      <Text style={[st.sportChipLabel, { fontFamily: f.bodyMed }]}>{t(`sport_${item.sport}`)}</Text>
      <Text style={st.sportChipLevel}>{fmtNum(item.level, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Social buttons                                                      */
/* ------------------------------------------------------------------ */
interface SocialLinks {
  instagramHandle?: string | null;
  whatsappNumber?: string | null;
  telegramUsername?: string | null;
}

function SocialButton({ icon, url }: { icon: keyof typeof FontAwesome.glyphMap; url: string | null }) {
  const onPress = () => { if (url) Linking.openURL(url).catch(() => {}); };
  return (
    <Pressable
      onPress={url ? onPress : undefined}
      style={[st.socialBtn, shadow.card, !url && st.socialBtnDisabled]}
      hitSlop={4}
    >
      <FontAwesome name={icon} size={17} color={url ? color.ink : color.ink3} />
    </Pressable>
  );
}

function SocialButtons({ links }: { links: SocialLinks }) {
  return (
    <View style={st.socialRow}>
      <SocialButton icon="instagram" url={links.instagramHandle ? `https://instagram.com/${links.instagramHandle}` : null} />
      <SocialButton icon="telegram" url={links.telegramUsername ? `https://t.me/${links.telegramUsername}` : null} />
      <SocialButton icon="whatsapp" url={links.whatsappNumber ? `https://wa.me/${links.whatsappNumber.replace(/[^\d+]/g, '')}` : null} />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Hero                                                                 */
/* ------------------------------------------------------------------ */
function ProfileHero() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const sports: SportLevel[] = user?.sports ?? [];
  const { data: aggregate } = useReviewAggregateQuery(user?.id);

  return (
    <Card>
      <Cover photoUrl={user?.coverPhotoUrl} />
      <View style={st.settingsRow}>
        <Pressable onPress={() => router.push('/settings')} hitSlop={8}>
          <Text style={[st.settingsLink, { fontFamily: f.bodyMed }]}>{t('settings_title')}</Text>
        </Pressable>
      </View>
      <View style={st.identity}>
        <View style={st.avatarFrame}>
          <Avatar initials={user?.initials ?? '?'} tone={user?.tone ?? 'a1'} size={84} photoUrl={user?.avatarUrl} />
        </View>

        <View style={st.nameRow}>
          <Text style={[st.name, { fontFamily: f.display }]} numberOfLines={1}>{user?.name ?? ''}</Text>
          <SocialButtons links={{
            instagramHandle: user?.instagramHandle,
            whatsappNumber: user?.whatsappNumber,
            telegramUsername: user?.telegramUsername,
          }} />
        </View>
        {user?.city ? <Text style={[st.ageCity, { fontFamily: f.body }]}>{user.city}</Text> : null}
        {user?.bio ? <Text style={[st.bio, { fontFamily: f.body }]}>{user.bio}</Text> : null}

        <View style={st.sportsRow}>
          {sports.map((s) => <SportChip key={s.sport} item={s} />)}
        </View>

        {/* Player Connection & Game Discovery v1 §11 — profile aggregate.
            Public per ReviewsController's own doc comment, so this always
            renders (an empty state, not hidden, when there's nothing yet). */}
        <View style={st.ratingRow}>
          <Feather name="star" size={13} color={color.star} />
          {aggregate && aggregate.reviewCount > 0 ? (
            <>
              <Text style={[st.ratingNum, { fontFamily: f.bodyBold }]}>
                {fmtNum(aggregate.averageOverall ?? 0, { maximumFractionDigits: 1 })}
              </Text>
              <Text style={[st.ratingMeta, { fontFamily: f.body }]}>
                · {t('reviews_count_label', { n: fmtNum(aggregate.reviewCount) })}
              </Text>
              {aggregate.wouldPlayAgainPercent != null ? (
                <Text style={[st.ratingMeta, { fontFamily: f.body }]}>
                  · {t('would_play_again_pct', { pct: fmtNum(aggregate.wouldPlayAgainPercent) })}
                </Text>
              ) : null}
            </>
          ) : (
            <Text style={[st.ratingMeta, { fontFamily: f.body }]}>{t('no_reviews_yet')}</Text>
          )}
        </View>
      </View>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* 4-stat grid                                                         */
/* ------------------------------------------------------------------ */
function StatGrid() {
  const { t } = useTranslation();
  const f = useFonts2();
  const { data: stats } = useMyStatsQuery();
  const cells: Array<{ key: string; value: number | null; color: string }> = [
    { key: 'stat_matches', value: stats?.matches ?? 0, color: color.ink },
    { key: 'stat_wins', value: stats?.wins ?? 0, color: color.win },
    { key: 'stat_losses', value: stats?.losses ?? 0, color: color.loss },
    { key: 'stat_rank', value: stats?.rank ?? null, color: color.court },
  ];
  return (
    <Card>
      <View style={st.statGrid}>
        {cells.map((c, i) => (
          <View key={c.key} style={[st.statCell, i > 0 && st.statCellDivider]}>
            <Text style={[st.statNum, { color: c.color }]}>{c.value == null ? '—' : fmtNum(c.value)}</Text>
            <Text style={[st.statLabel, { fontFamily: f.bodyMed }]}>{t(c.key)}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Achievements rail                                                   */
/* ------------------------------------------------------------------ */
function AchievementsRail() {
  const { t } = useTranslation();
  const f = useFonts2();
  const { data: stats } = useMyStatsQuery();
  const unlocked = ACHIEVEMENTS.filter((a) => stats?.achievements[a.id]);
  if (unlocked.length === 0) return null;
  return (
    <>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{t('achievements_title')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.achRow}>
        {unlocked.map((a) => (
          <View key={a.id} style={[st.achCard, shadow.card]}>
            <View style={st.achIcon}><Feather name={a.icon} size={18} color={color.court} /></View>
            <Text numberOfLines={2} style={[st.achLabel, { fontFamily: f.bodyMed }]}>{t(a.labelKey)}</Text>
          </View>
        ))}
      </ScrollView>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Week strip                                                          */
/* ------------------------------------------------------------------ */
function WeekStrip() {
  const { t } = useTranslation();
  const f = useFonts2();
  const days = getWeekDates();
  const today = new Date();
  return (
    <>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{t('week_title')}</Text>
      <Card>
        <View style={st.weekRow}>
          {days.map((d, i) => {
            const isToday = d.toDateString() === today.toDateString();
            return (
              <View key={i} style={st.weekCell}>
                <Text style={[st.weekDow, { fontFamily: f.bodyMed }]}>{fmtDate(d, { weekday: 'narrow' })}</Text>
                <View style={[st.weekDayNum, isToday && st.weekDayNumOn]}>
                  <Text style={[st.weekDayNumText, isToday && st.weekDayNumTextOn]}>{fmtDate(d, { day: 'numeric' })}</Text>
                </View>
                <View style={[st.weekDot, WEEK_ACTIVITY.has(i) && st.weekDotOn]} />
              </View>
            );
          })}
        </View>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Coach facet — v2.1 §2 "Profile = one page, Player | Coach facet       */
/* switcher shown only when the role is held." B8 (Roadmap V2) built the */
/* activation + edit flow the CoachProfile schema model had no way to    */
/* reach before (confirmed: no role-activation endpoint, no edit UI,     */
/* zero rows possible). Directory eligibility is "role held + profile    */
/* exists" — no separate discoverability opt-out for v1, see             */
/* api/src/coach/coach.service.ts's own doc comment for why               */
/* User.coachVisibility isn't reused for this (it governs something      */
/* else — coach<->student relationship display, per                      */
/* app/settings/privacy.tsx's own copy).                                  */
/* ------------------------------------------------------------------ */
function CoachProfileEditor() {
  const { t } = useTranslation();
  const f = useFonts2();
  const myProfile = useCoachStore((s) => s.myProfile);
  const updateMyProfile = useCoachStore((s) => s.updateMyProfile);
  const [sportsCoached, setSportsCoached] = useState<Array<{ sport: SportId; level: number }>>(
    (myProfile?.sportsCoached ?? []) as Array<{ sport: SportId; level: number }>,
  );
  const [experienceYears, setExperienceYears] = useState(myProfile?.experienceYears ?? 0);
  const [languages, setLanguages] = useState<LanguageCode[]>((myProfile?.languages ?? []) as LanguageCode[]);
  const [venues, setVenues] = useState(myProfile?.venues ?? []);
  const [certificationOnFile, setCertificationOnFile] = useState(myProfile?.certificationOnFile ?? false);
  const [venueDraft, setVenueDraft] = useState('');
  const [busy, setBusy] = useState(false);

  const selectedSports = sportsCoached.map((s) => s.sport);
  const addVenue = () => {
    const v = venueDraft.trim();
    if (!v || venues.includes(v)) return;
    setVenues([...venues, v]);
    setVenueDraft('');
  };
  const save = async () => {
    setBusy(true);
    try {
      await updateMyProfile({ sportsCoached, experienceYears, languages, venues, certificationOnFile });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold, marginTop: 0 }]}>{t('coach_edit_title')}</Text>
      <MultiSelectRow<SportId>
        label={t('coach_sports_coached')}
        value={selectedSports}
        options={SPORT_CONFIGS.map((sc) => ({ value: sc.id, label: t(sc.nameKey) }))}
        onChange={(sports) => setSportsCoached(sports.map((sport) => sportsCoached.find((s) => s.sport === sport) ?? { sport, level: 3 }))}
      />
      {sportsCoached.map((s) => (
        <NumberRow
          key={s.sport}
          label={`${t(SPORT_CONFIGS.find((sc) => sc.id === s.sport)!.nameKey)} — ${t('coach_level_label')}`}
          value={s.level}
          onChange={(v) => setSportsCoached((prev) => prev.map((x) => (x.sport === s.sport ? { ...x, level: v } : x)))}
        />
      ))}
      <NumberRow label={t('coach_experience_years')} value={experienceYears} onChange={setExperienceYears} />
      <MultiSelectRow<LanguageCode>
        label={t('coach_languages')}
        value={languages}
        options={(Object.keys(LOCALES) as LanguageCode[]).map((l) => ({ value: l, label: LOCALES[l].label }))}
        onChange={setLanguages}
      />
      <ToggleRow label={t('coach_certification_on_file')} value={certificationOnFile} onChange={setCertificationOnFile} />

      <Text style={[st.coachFieldLabel, { fontFamily: f.bodyMed }]}>{t('coach_venues')}</Text>
      <View style={st.venuesWrap}>
        {venues.map((v) => (
          <Pressable key={v} onPress={() => setVenues(venues.filter((x) => x !== v))} style={st.venueChip} accessibilityRole="button" accessibilityLabel={t('coach_remove_venue', { name: v })}>
            <Text style={[st.venueChipText, { fontFamily: f.bodyMed }]}>{v}</Text>
            <Feather name="x" size={13} color={color.ink2} />
          </Pressable>
        ))}
      </View>
      <View style={st.venueAddRow}>
        <View style={{ flex: 1 }}>
          <TextField value={venueDraft} onChangeText={setVenueDraft} placeholder={t('coach_add_venue_placeholder')} />
        </View>
        <Pressable onPress={addVenue} style={st.venueAddBtn} accessibilityRole="button" accessibilityLabel={t('coach_add_venue')}>
          <Feather name="plus" size={18} color={color.white} />
        </Pressable>
      </View>

      <View style={{ marginTop: space.md }}>
        <Btn label={t('coach_save')} kind="court" onPress={busy ? undefined : save} />
      </View>
    </Card>
  );
}

function CoachFacetSection() {
  const { t } = useTranslation();
  const myProfile = useCoachStore((s) => s.myProfile);
  const loaded = useCoachStore((s) => s.loaded);
  const fetchMyProfile = useCoachStore((s) => s.fetchMyProfile);
  const activate = useCoachStore((s) => s.activate);
  const [facet, setFacet] = useState<'player' | 'coach'>('player');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchMyProfile().catch(() => {});
  }, [fetchMyProfile]);

  if (!loaded) return null;

  if (!myProfile?.active) {
    return (
      <Card>
        <Text style={[st.sectionTitle, { marginTop: 0 }]}>{t('coach_become_title')}</Text>
        <Text style={st.coachBecomeDesc}>{t('coach_become_desc')}</Text>
        <Btn
          label={t('coach_become_cta')}
          onPress={busy ? undefined : async () => {
            setBusy(true);
            try { await activate(); } finally { setBusy(false); }
          }}
        />
      </Card>
    );
  }

  return (
    <View>
      <SegmentedControl
        segments={[
          { key: 'player', label: t('coach_facet_player') },
          { key: 'coach', label: t('coach_facet_coach') },
        ]}
        active={facet}
        onChange={(k) => setFacet(k as 'player' | 'coach')}
      />
      {facet === 'coach' ? <CoachProfileEditor /> : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Screen                                                               */
/* ------------------------------------------------------------------ */
export function ProfileScreen() {
  return (
    <View>
      <ProfileHero />
      <CoachFacetSection />
      <StatGrid />
      <AchievementsRail />
      <WeekStrip />
    </View>
  );
}

/* ------------------------------------------------------------------ */
const st = StyleSheet.create({
  settingsRow: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: space.md, paddingTop: space.sm },
  settingsLink: { fontSize: 13, color: color.court },
  cover: {
    height: 130, backgroundColor: color.court, overflow: 'hidden',
    borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card,
  },
  coverRing: {
    position: 'absolute', top: -40, end: -30, width: 140, height: 140, borderRadius: 70,
    borderWidth: 2, borderColor: 'rgba(216,242,75,.4)',
  },
  coverBaseline: { position: 'absolute', start: 0, end: 0, bottom: 22, height: 2, backgroundColor: 'rgba(255,255,255,.22)' },
  coverCenterline: { position: 'absolute', start: '50%', top: 22, bottom: 22, width: 2, backgroundColor: 'rgba(255,255,255,.16)' },
  coverServiceBox: {
    position: 'absolute', start: 24, end: 24, bottom: 46, height: 46,
    borderWidth: 2, borderColor: 'rgba(255,255,255,.16)', borderBottomWidth: 0,
  },
  identity: { paddingHorizontal: space.lg, paddingBottom: space.lg },
  avatarFrame: {
    width: 90, height: 90, borderRadius: 45, backgroundColor: color.card,
    alignItems: 'center', justifyContent: 'center', marginTop: -45,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginTop: space.sm },
  name: { fontSize: 20, color: color.ink, flexShrink: 1 },
  ageCity: { fontSize: 13, color: color.ink2, marginTop: 3 },
  bio: { fontSize: 13.5, color: color.ink, lineHeight: 20, marginTop: space.sm },

  sportsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: space.sm },
  ratingNum: { fontSize: 13, color: color.ink },
  ratingMeta: { fontSize: 12.5, color: color.ink2 },
  sportChip: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: color.courtSoft, borderRadius: radius.chip,
    paddingVertical: 7, paddingHorizontal: 12,
  },
  sportChipLabel: { fontSize: 12.5, color: color.court },
  sportChipLevel: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 12, color: color.court },

  socialRow: { flexDirection: 'row', gap: space.sm },
  socialBtn: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: color.card,
    borderWidth: 1, borderColor: color.line, alignItems: 'center', justifyContent: 'center',
  },
  socialBtnDisabled: { opacity: 0.4 },

  statGrid: { flexDirection: 'row', padding: space.md },
  statCell: { flex: 1, alignItems: 'center', gap: 4 },
  statCellDivider: { borderStartWidth: 1, borderStartColor: color.line },
  statNum: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 19 },
  statLabel: { fontSize: 11, color: color.ink2 },

  sectionTitle: { fontSize: 13, color: color.ink2, marginTop: space.md, marginBottom: 10 },

  achRow: { gap: space.sm, paddingBottom: 2 },
  achCard: {
    width: 96, backgroundColor: color.card, borderWidth: 1, borderColor: color.line,
    borderRadius: radius.module, padding: space.sm + 2, gap: space.sm,
  },
  achIcon: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: color.courtSoft,
    alignItems: 'center', justifyContent: 'center',
  },
  achLabel: { fontSize: 11.5, color: color.ink, lineHeight: 15 },

  weekRow: { flexDirection: 'row', padding: space.md, justifyContent: 'space-between' },
  weekCell: { alignItems: 'center', gap: 6 },
  weekDow: { fontSize: 11, color: color.ink3, textTransform: 'uppercase' },
  weekDayNum: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  weekDayNumOn: { backgroundColor: color.ink },
  weekDayNumText: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 12, color: color.ink },
  weekDayNumTextOn: { color: color.white },
  weekDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: 'transparent' },
  weekDotOn: { backgroundColor: color.ball, borderWidth: 1, borderColor: color.court },

  coachBecomeDesc: { fontSize: 13, color: color.ink2, lineHeight: 19, marginBottom: space.md },
  coachFieldLabel: { fontSize: 13, color: color.ink, marginTop: space.sm, marginBottom: 6 },
  venuesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.sm },
  venueChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: color.courtSoft, borderRadius: radius.chip,
    paddingVertical: 6, paddingHorizontal: 10,
  },
  venueChipText: { fontSize: 12.5, color: color.ink },
  venueAddRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  venueAddBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: color.court,
    alignItems: 'center', justifyContent: 'center', marginBottom: 2,
  },
});
