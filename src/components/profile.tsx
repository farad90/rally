/**
 * Rally profile — Me tab identity, v2 IA (v2 doc §5.1: Me is the
 * public-facing profile; role switching moved to the Account sheet
 * opened from the TopBar avatar, see app/account.tsx). Hero (cover,
 * avatar, bio, sport chips, socials), 4-stat grid, achievements rail,
 * week strip. Name/city/bio/sports come from the onboarded session
 * (Stage 6 — src/store/auth.ts); everything else stays mock data (per
 * project workflow) until the Activity Engine ships. The language
 * switcher moved to app/settings/language.tsx (Stage 6).
 */
import React from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Feather, FontAwesome } from '@expo/vector-icons';
import { Avatar, Card, useFonts2 } from '@/components/ui';
import { color, radius, shadow, space } from '@/theme/tokens';
import { fmtDate, fmtNum } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import { SportId } from '@/types/engine';

interface SportLevel { sport: SportId; level: number; }

const STATS = { matches: 68, wins: 46, losses: 22, rank: 4 };

interface Achievement { id: string; icon: keyof typeof Feather.glyphMap; labelKey: string; }
const ACHIEVEMENTS: Achievement[] = [
  { id: 'streak', icon: 'zap', labelKey: 'ach_streak' },
  { id: 'champion', icon: 'award', labelKey: 'ach_champion' },
  { id: 'century', icon: 'flag', labelKey: 'ach_century' },
  { id: 'early_bird', icon: 'sunrise', labelKey: 'ach_early_bird' },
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
  if (photoUrl) {
    return <Image source={{ uri: photoUrl }} style={st.cover} />;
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
  const f = useFonts2();
  const user = useAuthStore((s) => s.user);
  const sports: SportLevel[] = user?.sports ?? [];

  return (
    <Card>
      <Cover photoUrl={user?.coverPhotoUrl} />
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
  const cells: Array<{ key: string; value: number; color: string }> = [
    { key: 'stat_matches', value: STATS.matches, color: color.ink },
    { key: 'stat_wins', value: STATS.wins, color: color.win },
    { key: 'stat_losses', value: STATS.losses, color: color.loss },
    { key: 'stat_rank', value: STATS.rank, color: color.court },
  ];
  return (
    <Card>
      <View style={st.statGrid}>
        {cells.map((c, i) => (
          <View key={c.key} style={[st.statCell, i > 0 && st.statCellDivider]}>
            <Text style={[st.statNum, { color: c.color }]}>{fmtNum(c.value)}</Text>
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
  return (
    <>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{t('achievements_title')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.achRow}>
        {ACHIEVEMENTS.map((a) => (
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
/* Screen                                                               */
/* ------------------------------------------------------------------ */
export function ProfileScreen() {
  return (
    <View>
      <ProfileHero />
      <StatGrid />
      <AchievementsRail />
      <WeekStrip />
    </View>
  );
}

/* ------------------------------------------------------------------ */
const st = StyleSheet.create({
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
});
