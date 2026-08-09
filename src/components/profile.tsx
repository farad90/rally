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
import { Avatar, Btn, Card, Chip, LtrRow, SegmentedControl, TextField, useFonts2 } from '@/components/ui';
import { NumberRow, MultiSelectRow, ToggleRow } from '@/components/competition-forms';
import { SPORT_CONFIGS } from '@/components/explore';
import { color, radius, shadow, space } from '@/theme/tokens';
import { fmtDate, fmtNum, LOCALES } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import { useCoachStore } from '@/store/coach';
import { useMyStatsQuery } from '@/queries/stats';
import { useReviewAggregateQuery } from '@/queries/reviews';
import { useFollowersOfQuery, useFollowingOfQuery } from '@/queries/social';
import { useProfileMatchesQuery } from '@/queries/matches';
import { useActiveCompetitionsQuery, useProfileCommunitiesQuery } from '@/queries/profileAggregates';
import { usePlayerTraitAggregateQuery } from '@/queries/playerTraits';
import { ActivityCardData, MyStatsAchievements } from '@/api/types';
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
/* Followers/Following/Communities counts — Rally UX/Product PRD Phase 4, */
/* Instagram-style tappable numbers. Shared between both profiles.        */
/* ------------------------------------------------------------------ */
export function ProfileCountsRow({ userId }: { userId: string | undefined }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { data: followers = [] } = useFollowersOfQuery(userId);
  const { data: following = [] } = useFollowingOfQuery(userId);
  const { data: communities = [] } = useProfileCommunitiesQuery(userId);
  const followingPeopleCount = following.filter((flw) => flw.followeeType === 'user').length;

  const goTo = (pathname: '/profile/followers' | '/profile/following' | '/profile/communities') =>
    router.push({ pathname, params: { userId: userId ?? '' } });

  return (
    <View style={st.countsRow}>
      <Pressable onPress={() => goTo('/profile/followers')} style={st.countCell} accessibilityRole="button">
        <Text style={st.countNum}>{fmtNum(followers.length)}</Text>
        <Text style={[st.countLabel, { fontFamily: f.body }]}>{t('followers_title')}</Text>
      </Pressable>
      <Pressable onPress={() => goTo('/profile/following')} style={st.countCell} accessibilityRole="button">
        <Text style={st.countNum}>{fmtNum(followingPeopleCount)}</Text>
        <Text style={[st.countLabel, { fontFamily: f.body }]}>{t('following_title')}</Text>
      </Pressable>
      <Pressable onPress={() => goTo('/profile/communities')} style={st.countCell} accessibilityRole="button">
        <Text style={st.countNum}>{fmtNum(communities.length)}</Text>
        <Text style={[st.countLabel, { fontFamily: f.body }]}>{t('profile_communities_label')}</Text>
      </Pressable>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Review aggregate row — Player Connection & Game Discovery v1 §11.      */
/* Extracted out of ProfileHero (Phase 4's own reorg moved it near        */
/* Player Traits at the bottom of the page) and out of Other Profile's    */
/* own previously-duplicated inline copy — one shared component now.      */
/* Public regardless of profile tier, per ReviewsController's own doc     */
/* comment, so this always renders (an empty state, not hidden).         */
/* ------------------------------------------------------------------ */
export function ReviewRatingRow({ userId }: { userId: string | undefined }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const { data: aggregate } = useReviewAggregateQuery(userId);
  return (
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
  );
}

/* ------------------------------------------------------------------ */
/* Hero — Rally UX/Product PRD Phase 4 reorder: Cover -> Avatar ->        */
/* Display Name -> @username -> Edit Profile/Settings actions ->          */
/* Followers/Following/Communities counts -> Bio -> Sports & Level chips. */
/* Review aggregate moved out (see ReviewRatingRow, rendered near         */
/* Player Traits at the bottom of ProfileScreen instead).                 */
/* ------------------------------------------------------------------ */
function ProfileHero() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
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
        {user?.username ? <Text style={[st.username, { fontFamily: f.body }]}>{`@${user.username}`}</Text> : null}

        <View style={st.settingsRow}>
          <Pressable onPress={() => router.push('/profile/edit')} hitSlop={8}>
            <Text style={[st.settingsLink, { fontFamily: f.bodyMed }]}>{t('edit_profile_title')}</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/settings')} hitSlop={8}>
            <Text style={[st.settingsLink, { fontFamily: f.bodyMed }]}>{t('settings_title')}</Text>
          </Pressable>
        </View>

        <ProfileCountsRow userId={user?.id} />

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
/* Match History — Rally UX/Product PRD Phase 4. Replaces the old static  */
/* 4-stat grid with a tappable summary that expands into a real, paginated */
/* match list, each row linking to Phase 3's dedicated Match page.        */
/* Reusable across both profiles: My Profile passes a `summary` (its exact */
/* counts, from the caller-only GET /me/stats); Other Profile has no      */
/* per-arbitrary-user stats endpoint, so it omits `summary` and gets a    */
/* plain expand/collapse toggle instead of numeric cells — a stated,      */
/* honest scoping choice, not a fabricated number.                        */
/* ------------------------------------------------------------------ */
function MatchHistoryRow({ item, profileUserId, onPress }: { item: ActivityCardData; profileUserId: string; onPress: () => void }) {
  const f = useFonts2();
  const won = item.winner?.userId === profileUserId;
  const opponent = won ? item.loser : item.winner;
  const scoreText = (item.sets ?? []).map((set) => `${set.a}-${set.b}`).join(', ');
  return (
    <Pressable onPress={onPress} style={st.matchRow} accessibilityRole="button">
      <View style={[st.matchBadge, { backgroundColor: won ? color.win : color.loss }]}>
        <Text style={st.matchBadgeText}>{won ? 'W' : 'L'}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={[st.matchOpponent, { fontFamily: f.bodyMed }]}>{opponent?.name ?? ''}</Text>
        <Text numberOfLines={1} style={[st.matchMeta, { fontFamily: f.body }]}>
          {item.competitionName ? `${item.competitionName} · ` : ''}{fmtDate(new Date(item.createdAt), { month: 'short', day: 'numeric' })}
        </Text>
      </View>
      {scoreText ? <LtrRow><Text style={st.matchScore}>{scoreText}</Text></LtrRow> : null}
    </Pressable>
  );
}

export interface MatchHistorySummary { matches: number; wins: number; losses: number; }

export function MatchHistorySection({ userId, summary }: { userId: string | undefined; summary?: MatchHistorySummary }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const { data: page } = useProfileMatchesQuery(expanded ? userId : undefined);
  const winRate = summary && summary.matches > 0 ? Math.round((summary.wins / summary.matches) * 100) : null;

  const goToMatch = (id: string) => router.push({ pathname: '/match/[id]', params: { id } });

  return (
    <Card>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold, marginTop: 0, marginHorizontal: space.md }]}>{t('match_history_title')}</Text>
      {summary ? (
        <Pressable onPress={() => setExpanded((v) => !v)} style={st.statGrid} accessibilityRole="button">
          <View style={st.statCell}>
            <Text style={[st.statNum, { color: color.ink }]}>{fmtNum(summary.matches)}</Text>
            <Text style={[st.statLabel, { fontFamily: f.bodyMed }]}>{t('stat_matches')}</Text>
          </View>
          <View style={[st.statCell, st.statCellDivider]}>
            <Text style={[st.statNum, { color: color.win }]}>{fmtNum(summary.wins)}</Text>
            <Text style={[st.statLabel, { fontFamily: f.bodyMed }]}>{t('stat_wins')}</Text>
          </View>
          <View style={[st.statCell, st.statCellDivider]}>
            <Text style={[st.statNum, { color: color.loss }]}>{fmtNum(summary.losses)}</Text>
            <Text style={[st.statLabel, { fontFamily: f.bodyMed }]}>{t('stat_losses')}</Text>
          </View>
          <View style={[st.statCell, st.statCellDivider]}>
            <Text style={[st.statNum, { color: color.court }]}>{winRate == null ? '—' : `${fmtNum(winRate)}%`}</Text>
            <Text style={[st.statLabel, { fontFamily: f.bodyMed }]}>{t('stat_win_rate')}</Text>
          </View>
        </Pressable>
      ) : (
        <Pressable onPress={() => setExpanded((v) => !v)} style={st.matchToggleRow} accessibilityRole="button">
          <Text style={[st.matchToggleText, { fontFamily: f.bodyMed }]}>{expanded ? t('hide_match_history_btn') : t('view_match_history_btn')}</Text>
          <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={color.ink2} />
        </Pressable>
      )}
      {expanded ? (
        <View style={st.matchList}>
          {page?.items.length ? (
            page.items.map((item) => (
              <MatchHistoryRow key={item.id} item={item} profileUserId={userId!} onPress={() => goToMatch(item.id)} />
            ))
          ) : (
            <Text style={[st.emptyMatches, { fontFamily: f.body }]}>{t('no_matches_yet')}</Text>
          )}
        </View>
      ) : null}
    </Card>
  );
}

function MyMatchHistorySection() {
  const user = useAuthStore((s) => s.user);
  const { data: stats } = useMyStatsQuery();
  return (
    <MatchHistorySection
      userId={user?.id}
      summary={stats ? { matches: stats.matches, wins: stats.wins, losses: stats.losses } : undefined}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Active Ladders + Active Competitions — Rally UX/Product PRD Phase 4.   */
/* One backend fetch, bucketed client-side by stageType === 'ladder'.     */
/* ------------------------------------------------------------------ */
export function ActiveLaddersAndCompetitionsSection({ userId }: { userId: string | undefined }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const { data } = useActiveCompetitionsQuery(userId);
  if (!data || data.length === 0) return null;

  const ladders = data.filter((e) => e.stageType === 'ladder');
  const others = data.filter((e) => e.stageType !== 'ladder');
  const goTo = (competitionId: string) => router.push({ pathname: '/competition/[id]', params: { id: competitionId } });

  return (
    <>
      {ladders.length > 0 ? (
        <>
          <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{t('active_ladders_title')}</Text>
          <Card>
            {ladders.map((e, i) => (
              <Pressable key={e.entryId} onPress={() => goTo(e.competitionId)} style={[st.competitionRow, i > 0 && st.competitionRowDivider]} accessibilityRole="button">
                <Text numberOfLines={1} style={[st.competitionName, { fontFamily: f.bodyMed }]}>{e.competitionName}</Text>
                <Text style={st.competitionRank}>{e.rank != null ? `#${fmtNum(e.rank)}` : '—'}</Text>
              </Pressable>
            ))}
          </Card>
        </>
      ) : null}
      {others.length > 0 ? (
        <>
          <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{t('active_competitions_title')}</Text>
          <Card>
            {others.map((e, i) => (
              <Pressable key={e.entryId} onPress={() => goTo(e.competitionId)} style={[st.competitionRow, i > 0 && st.competitionRowDivider]} accessibilityRole="button">
                <Text numberOfLines={1} style={[st.competitionName, { fontFamily: f.bodyMed }]}>{e.competitionName}</Text>
                <Text style={[st.competitionMeta, { fontFamily: f.body }]}>{t(`stage_type_${e.stageType}`)}</Text>
              </Pressable>
            ))}
          </Card>
        </>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Player Traits — Rally UX/Product PRD Phase 4 §5. A genuinely separate  */
/* reputation system from the star-rating Review above (ships ALONGSIDE   */
/* it, per the confirmed product decision) — explicitly NOT labeled       */
/* "Reviews". Renders an honest empty state below the display threshold   */
/* rather than an empty section, and never exposes rater identity (the    */
/* aggregate endpoint itself never returns one).                          */
/* ------------------------------------------------------------------ */
export function PlayerTraitsSection({ userId }: { userId: string | undefined }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const { data } = usePlayerTraitAggregateQuery(userId);
  if (!data) return null;
  return (
    <>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{t('player_traits_title')}</Text>
      <Card>
        {data.traits.length > 0 ? (
          <View style={st.traitChipsWrap}>
            {data.traits.map((tr) => (
              <View key={tr.tag} style={st.traitChip}>
                <Text style={[st.traitChipText, { fontFamily: f.bodyMed }]}>{t(`player_trait_${tr.tag}`)}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={[st.emptyMatches, { fontFamily: f.body }]}>{t('player_traits_empty')}</Text>
        )}
      </Card>
    </>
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
/* Screen — Rally UX/Product PRD Phase 4 §6 final order: Hero (cover ->   */
/* avatar -> name -> @username -> edit/settings -> counts -> bio ->       */
/* sports) -> interactive Match Statistics -> Active Ladders -> Active    */
/* Competitions -> Player Traits -> Review aggregate (kept, reputation-   */
/* adjacent to Player Traits) -> AchievementsRail -> CoachFacetSection.   */
/* WeekStrip removed outright — the mock "Activity" strip PRD §11 bans.   */
/* ------------------------------------------------------------------ */
export function ProfileScreen() {
  const user = useAuthStore((s) => s.user);
  return (
    <View>
      <ProfileHero />
      <MyMatchHistorySection />
      <ActiveLaddersAndCompetitionsSection userId={user?.id} />
      <PlayerTraitsSection userId={user?.id} />
      <Card><ReviewRatingRow userId={user?.id} /></Card>
      <AchievementsRail />
      <CoachFacetSection />
    </View>
  );
}

/* ------------------------------------------------------------------ */
const st = StyleSheet.create({
  settingsRow: { flexDirection: 'row', justifyContent: 'flex-start', gap: space.md, marginTop: space.sm },
  countsRow: { flexDirection: 'row', gap: space.lg, marginTop: space.md },
  countCell: { alignItems: 'flex-start' },
  countNum: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 15, color: color.ink },
  countLabel: { fontSize: 11.5, color: color.ink2, marginTop: 1 },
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
  username: { fontSize: 13.5, color: color.ink3 },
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

  matchToggleRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: space.md,
  },
  matchToggleText: { fontSize: 13.5, color: color.court },
  matchList: { paddingHorizontal: space.md, paddingBottom: space.md, gap: space.sm },
  matchRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 6 },
  matchBadge: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  matchBadgeText: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 12, color: color.white },
  matchOpponent: { fontSize: 13.5, color: color.ink },
  matchMeta: { fontSize: 11.5, color: color.ink3, marginTop: 1 },
  matchScore: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 12.5, color: color.ink2 },
  emptyMatches: { fontSize: 12.5, color: color.ink3, textAlign: 'center', paddingVertical: space.md },

  competitionRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: space.md, paddingVertical: 12,
  },
  competitionRowDivider: { borderTopWidth: 1, borderTopColor: color.line },
  competitionName: { flex: 1, fontSize: 13.5, color: color.ink, marginEnd: space.sm },
  competitionRank: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 13, color: color.court },
  competitionMeta: { fontSize: 12, color: color.ink2 },

  traitChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, padding: space.md },
  traitChip: {
    backgroundColor: color.courtSoft, borderRadius: radius.chip,
    paddingVertical: 7, paddingHorizontal: 12,
  },
  traitChipText: { fontSize: 12.5, color: color.court },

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
