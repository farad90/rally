/**
 * Rally Explore — Stage 5 domain file (v2 doc §5: search + discovery
 * merged; v2.1 doc §3: Coaches section/shelf). Universal search bar +
 * sectioned results + per-section "see all" filters live here; the
 * zero-state shelves and Partner Finder browse UI get APPENDED in the
 * same file per project workflow. Mock index typed with src/types/engine.ts
 * shapes. Sport is configuration — every sport-aware bit here iterates
 * SPORT_CONFIGS, never branches on a literal sport id.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Avatar, Card, Chip, RoleChip, useFonts2 } from '@/components/ui';
import { COMPETITION } from '@/components/feed';
import { color, radius, shadow, space } from '@/theme/tokens';
import { currentLocale, fmtDate, fmtNum, LOCALES } from '@/i18n';
import {
  EventSummary, LanguageCode, PartnerRequest, SportConfig, SportId, VenueSummary,
} from '@/types/engine';
import {
  VENUES as CHAT_VENUES, findPerson, slotDate, useChatStore,
} from '@/store/chat';
import { useAuthStore } from '@/store/auth';
import { useCommunitySearchQuery } from '@/queries/community';
import { searchUsers } from '@/store/social';
import { searchCoaches } from '@/store/coach';
import { CoachDirectoryEntry, UserSearchResult } from '@/api/types';

/* ------------------------------------------------------------------ */
/* Sport is configuration — CLAUDE.md v2 rule. Every filter/chip below   */
/* iterates this array; nothing branches on a literal sport string.     */
/* ------------------------------------------------------------------ */
export const SPORT_CONFIGS: SportConfig[] = [
  { id: 'tennis', nameKey: 'sport_tennis', icon: 'zap' },
  { id: 'padel', nameKey: 'sport_padel', icon: 'zap' },
  { id: 'pickleball', nameKey: 'sport_pickleball', icon: 'zap' },
];

/** Mock "my level" per sport — used to filter "Needs a partner" to
 *  requests roughly matching the viewer, and coach/player level chips. */
const MY_LEVEL: Record<SportId, number> = { tennis: 4.5, padel: 3.5, pickleball: 3 };

/* ------------------------------------------------------------------ */
/* Players/Coaches are real backend data as of B8 (Roadmap V2) — see    */
/* the fetch effects in ExploreScreen below (searchUsers/searchCoaches, */
/* @/store/social + @/store/coach). Everything else in this section     */
/* stays mock — names/bios/cities are UGC → never localized.            */
/* ------------------------------------------------------------------ */
const EVENTS: EventSummary[] = [
  { id: 'ev1', name: 'Sunset Padel Night', sport: 'padel', dayOffset: 3, hour: 17, venueName: 'Bayview Courts', distanceKm: 6 },
  { id: 'ev2', name: 'Weekend Tennis Mixer', sport: 'tennis', dayOffset: 5, hour: 10, venueName: 'Club Pinehurst', distanceKm: 3 },
  { id: 'ev3', name: 'Pickleball Social', sport: 'pickleball', dayOffset: 2, hour: 18, venueName: 'Downtown Pickleball Club', distanceKm: 14 },
];

const VENUES: VenueSummary[] = CHAT_VENUES.map((v, i) => ({
  id: v.id, name: v.name, city: i === 2 ? 'The Hague' : 'Rotterdam', distanceKm: 3 + i * 4, courts: v.courts.length,
}));

interface CompetitionResult { id: string; name: string; sport: SportId; formatKey: string; }
const COMPETITIONS: CompetitionResult[] = [
  { id: COMPETITION.id, name: COMPETITION.name, sport: 'tennis', formatKey: 'fmt_ladders' },
  { id: 'comp2', name: 'Spring Doubles Open', sport: 'tennis', formatKey: 'fmt_tournaments' },
  { id: 'comp3', name: 'Metro Padel League', sport: 'padel', formatKey: 'fmt_leagues' },
];

interface MiniTournament { id: string; name: string; sport: SportId; dayOffset: number; }
const MINI_TOURNAMENTS: MiniTournament[] = [
  { id: 'mt1', name: 'Saturday Padel Knockout', sport: 'padel', dayOffset: 4 },
  { id: 'mt2', name: 'Sunday Tennis Round Robin', sport: 'tennis', dayOffset: 5 },
];

/* ------------------------------------------------------------------ */
/* Locale-correct matching — never breaks fa/ar by naive .toLowerCase() */
/* ------------------------------------------------------------------ */
function localeIncludes(haystack: string, needle: string, tag: string): boolean {
  return haystack.toLocaleLowerCase(tag).includes(needle.toLocaleLowerCase(tag));
}

const DISTANCE_BUCKETS = [
  { key: 'distance_5', max: 5 },
  { key: 'distance_10', max: 10 },
  { key: 'distance_25', max: 25 },
  { key: 'fmt_all', max: Infinity },
] as const;

const LEVEL_BUCKETS = [
  { key: 'level_beginner', min: 1, max: 2.5 },
  { key: 'level_intermediate', min: 3, max: 4.5 },
  { key: 'level_advanced', min: 5, max: 7 },
  { key: 'fmt_all', min: 0, max: 99 },
] as const;

/** Players/Coaches "nearby" — user-confirmed geo strategy (B8, Roadmap V2):
 *  no lat/lng anywhere in the schema, so "nearby" means same city string as
 *  the viewer's own `User.city`, not a real distance radius. Only these two
 *  sections use this bucket set; Events/Venues keep the mock DISTANCE_BUCKETS
 *  above (out of B8's scope — no backend Event/Venue directory exists). */
const CITY_BUCKETS = [
  { key: 'city_nearby' },
  { key: 'fmt_all' },
] as const;

/* ------------------------------------------------------------------ */
/* Shared result row — Players/Coaches/Competitions/Clubs/Events/Venues */
/* all render through this; no new card anatomy per section.           */
/* ------------------------------------------------------------------ */
function ResultRow({ initials, tone, icon, name, subtitle, coach, action, onPress }: {
  initials?: string; tone?: string; icon?: keyof typeof Feather.glyphMap;
  name: string; subtitle: string; coach?: boolean; action?: React.ReactNode; onPress?: () => void;
}) {
  const f = useFonts2();
  const body = (
    <>
      {initials ? (
        <Avatar initials={initials} tone={tone ?? 'a1'} size={40} />
      ) : (
        <View style={st.iconAvatar}><Feather name={icon ?? 'circle'} size={16} color={color.court} /></View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text numberOfLines={1} style={[st.rowName, { fontFamily: f.bodyBold }]}>{name}</Text>
          {coach ? <RoleChip kind="coach" /> : null}
        </View>
        <Text numberOfLines={1} style={[st.rowSub, { fontFamily: f.body }]}>{subtitle}</Text>
      </View>
      {action}
    </>
  );
  return onPress ? (
    <Pressable style={[st.row, shadow.card]} onPress={onPress}>{body}</Pressable>
  ) : (
    <View style={[st.row, shadow.card]}>{body}</View>
  );
}

/* ------------------------------------------------------------------ */
/* Search bar                                                           */
/* ------------------------------------------------------------------ */
function SearchBar({ value, onChange, onFocus, onBlur }: {
  value: string; onChange: (v: string) => void; onFocus: () => void; onBlur: () => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <View style={[st.searchBar, shadow.card]}>
      <Feather name="search" size={17} color={color.ink3} />
      <TextInput
        value={value}
        onChangeText={onChange}
        onFocus={onFocus}
        onBlur={onBlur}
        placeholder={t('search_placeholder')}
        placeholderTextColor={color.ink3}
        style={[st.searchInput, { fontFamily: f.body, color: color.ink }]}
      />
      {value ? (
        <Pressable onPress={() => onChange('')} hitSlop={8}>
          <Feather name="x" size={16} color={color.ink3} />
        </Pressable>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Filter chip row — sport/distance/level (+ language for coaches)      */
/* ------------------------------------------------------------------ */
function FilterRow({ label, options, active, onChange }: {
  label: string; options: Array<{ key: string; label: string }>; active: string; onChange: (k: string) => void;
}) {
  const f = useFonts2();
  return (
    <View style={{ marginBottom: space.sm }}>
      <Text style={[st.filterLabel, { fontFamily: f.bodyMed }]}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        {options.map((o) => (
          <Chip key={o.key} label={o.label} active={active === o.key} onPress={() => onChange(o.key)} />
        ))}
      </ScrollView>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Section keys + config                                                */
/* ------------------------------------------------------------------ */
type SectionKey = 'players' | 'coaches' | 'competitions' | 'clubs' | 'events' | 'venues' | 'partners';
const SECTION_ORDER: SectionKey[] = ['players', 'coaches', 'competitions', 'clubs', 'events', 'venues', 'partners'];
const SECTION_TITLE_KEY: Record<SectionKey, string> = {
  players: 'search_players', coaches: 'search_coaches', competitions: 'search_competitions',
  clubs: 'search_clubs', events: 'search_events', venues: 'search_venues', partners: 'search_partner_requests',
};

/* ------------------------------------------------------------------ */
/* Screen                                                               */
/* ------------------------------------------------------------------ */
export function ExploreScreen() {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const tag = currentLocale().tag;

  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [focused, setFocused] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [activeSection, setActiveSection] = useState<SectionKey | null>(null);
  const [sportFilter, setSportFilter] = useState<SportId | 'fmt_all'>('fmt_all');
  const [distanceFilter, setDistanceFilter] = useState<string>('fmt_all');
  const [cityFilter, setCityFilter] = useState<string>('fmt_all');
  const [levelFilter, setLevelFilter] = useState<string>('fmt_all');
  const [langFilter, setLangFilter] = useState<LanguageCode | 'fmt_all'>('fmt_all');
  const [players, setPlayers] = useState<UserSearchResult[]>([]);
  const [coaches, setCoaches] = useState<CoachDirectoryEntry[]>([]);

  const partnerRequests = useChatStore((s) => s.partnerRequests);
  const applyToPartnerRequest = useChatStore((s) => s.applyToPartnerRequest);
  const simulateApplicant = useChatStore((s) => s.simulateApplicant);
  const acceptApplicant = useChatStore((s) => s.acceptApplicant);
  const openOrCreateDm = useChatStore((s) => s.openOrCreateDm);
  const myId = useAuthStore((s) => s.user?.id) ?? '';
  const myCity = useAuthStore((s) => s.user?.city) || '';
  // Real Clubs data (deliverable 5c, migrated to React Query by B6) — the
  // query key includes the debounced search term, so React Query itself
  // handles the "fires on mount and again on every debounced query change"
  // behavior (plus caching/dedup) the old useEffect+zustand version had to
  // hand-roll. Every other section here stays a local mock filter; only
  // Clubs has a real backend list to call.
  const { data: communityResults = [] } = useCommunitySearchQuery(debounced.trim() || undefined);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const q = debounced.trim();
    if (q.length < 2) return;
    setRecent((prev) => [q, ...prev.filter((r) => r.toLocaleLowerCase(tag) !== q.toLocaleLowerCase(tag))].slice(0, 5));
  }, [debounced, tag]);

  // Real Players/Coaches data (B8, Roadmap V2) — same "fires on mount and
  // on every debounced query change" shape as Clubs above. Sport/level/city
  // filtering stays client-side (same as before B8) since it's applied over
  // this already-fetched name-search result set, not re-queried per chip.
  useEffect(() => {
    const q = debounced.trim();
    searchUsers(q, undefined, { excludeSelf: true }).then(setPlayers).catch(() => {});
    searchCoaches({ q: q || undefined }).then(setCoaches).catch(() => {});
  }, [debounced]);

  const distanceMax = DISTANCE_BUCKETS.find((b) => b.key === distanceFilter)!.max;
  const levelBand = LEVEL_BUCKETS.find((b) => b.key === levelFilter)!;
  const withinDistance = (km: number) => km <= distanceMax;
  const withinCity = (city: string) => cityFilter === 'fmt_all' || (myCity !== '' && city === myCity);
  const withinLevel = (lvl: number) => lvl >= levelBand.min && lvl <= levelBand.max;
  const matchesSport = (sport: SportId) => sportFilter === 'fmt_all' || sportFilter === sport;
  const matchesAnySport = (sports: Array<{ sport: string; level: number }>) =>
    sportFilter === 'fmt_all' || sports.some((s) => s.sport === sportFilter);
  const matchesLang = (langs: string[]) => langFilter === 'fmt_all' || langs.includes(langFilter);
  /** Which of a multi-sport player/coach's levels to show for the current
   *  sport filter — the sport filter's own match, else their first sport. */
  const displaySport = (sports: Array<{ sport: string; level: number }>) =>
    (sportFilter !== 'fmt_all' ? sports.find((s) => s.sport === sportFilter) : undefined) ?? sports[0];

  const q = debounced.trim();
  const searching = q.length > 0;

  const matchPlayers = players.filter((p) => p.sports.length > 0 && localeIncludes(p.name, q, tag));
  const matchCoaches = coaches.filter((c) => localeIncludes(c.name, q, tag) || localeIncludes(c.bio, q, tag));
  const matchCompetitions = COMPETITIONS.filter((c) => localeIncludes(c.name, q, tag));
  const matchClubs = communityResults; // already server-filtered by `search=` above
  const matchEvents = EVENTS.filter((e) => localeIncludes(e.name, q, tag));
  const matchVenues = VENUES.filter((v) => localeIncludes(v.name, q, tag));
  const matchPartners = partnerRequests.filter((r) => {
    const creator = findPerson(r.creatorId);
    return creator ? localeIncludes(creator.name, q, tag) || localeIncludes(t(`sport_${r.sport}`), q, tag) : localeIncludes(t(`sport_${r.sport}`), q, tag);
  });

  const totalMatches = matchPlayers.length + matchCoaches.length + matchCompetitions.length
    + matchClubs.length + matchEvents.length + matchVenues.length + matchPartners.length;

  const onContactCoach = async (coach: CoachDirectoryEntry) => {
    try {
      const conversationId = await openOrCreateDm({ id: coach.id, name: coach.name, initials: coach.initials, tone: coach.tone, avatarUrl: coach.avatarUrl });
      router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
    } catch {
      // network/validation errors are already toasted by the api client
    }
  };

  const onApply = (request: PartnerRequest) => applyToPartnerRequest(request.id);

  /* ---- "see all" filtered view ---- */
  if (activeSection) {
    return (
      <View>
        <Pressable style={st.backRow} onPress={() => setActiveSection(null)}>
          <Feather name="chevron-left" size={18} color={color.ink} />
          <Text style={[st.backText, { fontFamily: f.bodyBold }]}>{t(SECTION_TITLE_KEY[activeSection])}</Text>
        </Pressable>

        <FilterRow
          label={t('filter_sport')}
          options={[{ key: 'fmt_all', label: t('fmt_all') }, ...SPORT_CONFIGS.map((sc) => ({ key: sc.id, label: t(sc.nameKey) }))]}
          active={sportFilter}
          onChange={(k) => setSportFilter(k as SportId | 'fmt_all')}
        />
        {(activeSection === 'players' || activeSection === 'coaches') ? (
          <FilterRow
            label={t('filter_city')}
            options={CITY_BUCKETS.map((b) => ({ key: b.key, label: t(b.key) }))}
            active={cityFilter}
            onChange={setCityFilter}
          />
        ) : (
          <FilterRow
            label={t('filter_distance')}
            options={DISTANCE_BUCKETS.map((b) => ({ key: b.key, label: t(b.key) }))}
            active={distanceFilter}
            onChange={setDistanceFilter}
          />
        )}
        <FilterRow
          label={t('filter_level')}
          options={LEVEL_BUCKETS.map((b) => ({ key: b.key, label: t(b.key) }))}
          active={levelFilter}
          onChange={setLevelFilter}
        />
        {activeSection === 'coaches' ? (
          <FilterRow
            label={t('filter_language')}
            options={[{ key: 'fmt_all', label: t('fmt_all') }, ...(Object.keys(LOCALES) as LanguageCode[]).map((l) => ({ key: l, label: LOCALES[l].label }))]}
            active={langFilter}
            onChange={(k) => setLangFilter(k as LanguageCode | 'fmt_all')}
          />
        ) : null}

        <View style={{ marginTop: space.sm }}>
          {activeSection === 'players' && matchPlayers
            .filter((p) => matchesAnySport(p.sports) && withinCity(p.city) && p.sports.some((s) => withinLevel(s.level)))
            .map((p) => {
              const shown = displaySport(p.sports)!;
              return (
                <ResultRow key={p.id} initials={p.initials} tone={p.tone} name={p.name}
                  subtitle={`${t(SPORT_CONFIGS.find((sc) => sc.id === shown.sport)!.nameKey)} · ${fmtNum(shown.level, { minimumFractionDigits: 1 })}${p.city ? ` · ${p.city}` : ''}`} />
              );
            })}
          {activeSection === 'coaches' && matchCoaches
            .filter((c) => matchesAnySport(c.sportsCoached) && withinCity(c.city) && matchesLang(c.languages))
            .map((c) => <CoachRow key={c.id} coach={c} onPress={() => router.push({ pathname: '/coach/[id]', params: { id: c.id } })} onContact={() => onContactCoach(c)} />)}
          {activeSection === 'competitions' && matchCompetitions.filter((c) => matchesSport(c.sport)).map((c) => (
            <ResultRow key={c.id} icon="award" name={c.name}
              subtitle={`${t(SPORT_CONFIGS.find((sc) => sc.id === c.sport)!.nameKey)} · ${t(c.formatKey)}`}
              onPress={() => router.push('/competitions')} />
          ))}
          {activeSection === 'clubs' && matchClubs.filter((c) => c.sports.some(matchesSport)).map((c) => (
            <ResultRow key={c.id} icon="home" name={c.name}
              subtitle={c.sports.map((sp) => t(`sport_${sp}`)).join(' · ')}
              onPress={() => router.push({ pathname: '/community/[id]', params: { id: c.id } })} />
          ))}
          {activeSection === 'events' && matchEvents.filter((e) => matchesSport(e.sport) && withinDistance(e.distanceKm)).map((e) => (
            <ResultRow key={e.id} icon="calendar" name={e.name}
              subtitle={`${t(SPORT_CONFIGS.find((sc) => sc.id === e.sport)!.nameKey)} · ${fmtDate(slotDate(e.dayOffset, e.hour), { weekday: 'short', day: 'numeric', month: 'short' })}`} />
          ))}
          {activeSection === 'venues' && matchVenues.filter((v) => withinDistance(v.distanceKm)).map((v) => (
            <ResultRow key={v.id} icon="map-pin" name={v.name}
              subtitle={`${v.city} · ${fmtNum(v.courts)} ${t('courts_label')}`} />
          ))}
          {activeSection === 'partners' && matchPartners.filter((r) => matchesSport(r.sport)).map((r) => (
            <PartnerRequestRow key={r.id} request={r} onApply={() => onApply(r)}
              onSimulateApplicant={() => simulateApplicant(r.id)} onAccept={(applicantId) => acceptApplicant(r.id, applicantId)} />
          ))}
        </View>
      </View>
    );
  }

  /* ---- search results ---- */
  if (searching) {
    return (
      <View>
        <SearchBar value={query} onChange={setQuery} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
        {totalMatches === 0 ? (
          <View style={st.emptyBox}>
            <Text style={[st.emptyText, { fontFamily: f.body }]}>{t('search_empty', { query: q })}</Text>
          </View>
        ) : (
          <>
            <SearchSection title={t('search_players')} count={matchPlayers.length} onSeeAll={() => setActiveSection('players')}>
              {matchPlayers.slice(0, 3).map((p) => {
                const shown = displaySport(p.sports)!;
                return (
                  <ResultRow key={p.id} initials={p.initials} tone={p.tone} name={p.name}
                    subtitle={`${t(SPORT_CONFIGS.find((sc) => sc.id === shown.sport)!.nameKey)} · ${fmtNum(shown.level, { minimumFractionDigits: 1 })}${p.city ? ` · ${p.city}` : ''}`} />
                );
              })}
            </SearchSection>
            <SearchSection title={t('search_coaches')} count={matchCoaches.length} onSeeAll={() => setActiveSection('coaches')}>
              {matchCoaches.slice(0, 3).map((c) => (
                <CoachRow key={c.id} coach={c} onPress={() => router.push({ pathname: '/coach/[id]', params: { id: c.id } })} onContact={() => onContactCoach(c)} />
              ))}
            </SearchSection>
            <SearchSection title={t('search_competitions')} count={matchCompetitions.length} onSeeAll={() => setActiveSection('competitions')}>
              {matchCompetitions.slice(0, 3).map((c) => (
                <ResultRow key={c.id} icon="award" name={c.name}
                  subtitle={`${t(SPORT_CONFIGS.find((sc) => sc.id === c.sport)!.nameKey)} · ${t(c.formatKey)}`}
                  onPress={() => router.push('/competitions')} />
              ))}
            </SearchSection>
            <SearchSection title={t('search_clubs')} count={matchClubs.length} onSeeAll={() => setActiveSection('clubs')}>
              {matchClubs.slice(0, 3).map((c) => (
                <ResultRow key={c.id} icon="home" name={c.name}
                  subtitle={c.sports.map((sp) => t(`sport_${sp}`)).join(' · ')}
                  onPress={() => router.push({ pathname: '/community/[id]', params: { id: c.id } })} />
              ))}
            </SearchSection>
            <SearchSection title={t('search_events')} count={matchEvents.length} onSeeAll={() => setActiveSection('events')}>
              {matchEvents.slice(0, 3).map((e) => (
                <ResultRow key={e.id} icon="calendar" name={e.name}
                  subtitle={`${t(SPORT_CONFIGS.find((sc) => sc.id === e.sport)!.nameKey)} · ${fmtDate(slotDate(e.dayOffset, e.hour), { weekday: 'short', day: 'numeric', month: 'short' })}`} />
              ))}
            </SearchSection>
            <SearchSection title={t('search_venues')} count={matchVenues.length} onSeeAll={() => setActiveSection('venues')}>
              {matchVenues.slice(0, 3).map((v) => (
                <ResultRow key={v.id} icon="map-pin" name={v.name} subtitle={`${v.city} · ${fmtNum(v.courts)} ${t('courts_label')}`} />
              ))}
            </SearchSection>
            <SearchSection title={t('search_partner_requests')} count={matchPartners.length} onSeeAll={() => setActiveSection('partners')}>
              {matchPartners.slice(0, 3).map((r) => (
                <PartnerRequestRow key={r.id} request={r} onApply={() => onApply(r)}
              onSimulateApplicant={() => simulateApplicant(r.id)} onAccept={(applicantId) => acceptApplicant(r.id, applicantId)} />
              ))}
            </SearchSection>
          </>
        )}
      </View>
    );
  }

  /* ---- zero-state: discovery shelves (v2 doc §5) ---- */
  const needsPartner = partnerRequests.filter((r) =>
    r.status === 'open' && r.creatorId !== myId && r.levelMin <= MY_LEVEL[r.sport] && r.levelMax >= MY_LEVEL[r.sport]
  );
  const openRegistration = COMPETITIONS.filter((c) => c.id !== COMPETITION.id);
  const coachesNearby = myCity ? coaches.filter((c) => c.city === myCity) : [];
  const suggestedPlayers = players.filter((p) => p.sports.length > 0).slice(0, 4);
  const suggestedClubs = communityResults.slice(0, 2);

  return (
    <View>
      <SearchBar value={query} onChange={setQuery} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
      {focused && recent.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.md }}>
          <Text style={[st.filterLabel, { fontFamily: f.bodyMed, width: '100%' }]}>{t('recent_searches')}</Text>
          {recent.map((r) => (
            <Chip key={r} label={r} onPress={() => setQuery(r)} />
          ))}
        </View>
      ) : null}

      {needsPartner.length > 0 ? (
        <Shelf title={t('shelf_needs_partner')}>
          {needsPartner.map((r) => <PartnerShelfCard key={r.id} request={r} onApply={() => onApply(r)} />)}
        </Shelf>
      ) : null}

      {openRegistration.length > 0 ? (
        <Shelf title={t('shelf_open_registration')}>
          {openRegistration.map((c) => (
            <ShelfCard key={c.id} icon="award" name={c.name}
              subtitle={`${t(SPORT_CONFIGS.find((sc) => sc.id === c.sport)!.nameKey)} · ${t(c.formatKey)}`}
              onPress={() => router.push('/competitions')} />
          ))}
        </Shelf>
      ) : null}

      {coachesNearby.length >= 3 ? (
        <Shelf title={t('shelf_coaches_near_you')}>
          {coachesNearby.map((c) => <CoachShelfCard key={c.id} coach={c} onPress={() => router.push({ pathname: '/coach/[id]', params: { id: c.id } })} onContact={() => onContactCoach(c)} />)}
        </Shelf>
      ) : null}

      {MINI_TOURNAMENTS.length > 0 ? (
        <Shelf title={t('shelf_mini_tournaments')}>
          {MINI_TOURNAMENTS.map((mt) => (
            <ShelfCard key={mt.id} icon="award" name={mt.name}
              subtitle={`${t(SPORT_CONFIGS.find((sc) => sc.id === mt.sport)!.nameKey)} · ${fmtDate(slotDate(mt.dayOffset, 9), { weekday: 'short', day: 'numeric', month: 'short' })}`}
              onPress={() => router.push('/competitions')} />
          ))}
        </Shelf>
      ) : null}

      <Shelf title={t('shelf_suggested')}>
        {suggestedPlayers.map((p) => {
          const shown = displaySport(p.sports)!;
          return (
            <ShelfCard key={p.id} initials={p.initials} tone={p.tone} name={p.name}
              subtitle={`${t(SPORT_CONFIGS.find((sc) => sc.id === shown.sport)!.nameKey)} · ${fmtNum(shown.level, { minimumFractionDigits: 1 })}`} />
          );
        })}
        {suggestedClubs.map((c) => (
          <ShelfCard key={c.id} icon="home" name={c.name}
            subtitle={c.sports.map((sp) => t(`sport_${sp}`)).join(' · ')}
            onPress={() => router.push({ pathname: '/community/[id]', params: { id: c.id } })} />
        ))}
      </Shelf>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Zero-state shelves — horizontal rails, Stage 3 card visual language  */
/* (competition.tsx's Discover strip), no new card anatomy.             */
/* ------------------------------------------------------------------ */
function Shelf({ title, children }: { title: string; children: React.ReactNode }) {
  const f = useFonts2();
  return (
    <View style={{ marginBottom: space.md }}>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold, marginBottom: space.sm }]}>{title}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingBottom: 2 }}>
        {children}
      </ScrollView>
    </View>
  );
}

function ShelfCard({ initials, tone, icon, name, subtitle, onPress }: {
  initials?: string; tone?: string; icon?: keyof typeof Feather.glyphMap; name: string; subtitle: string; onPress?: () => void;
}) {
  const f = useFonts2();
  const body = (
    <>
      {initials ? <Avatar initials={initials} tone={tone ?? 'a1'} size={34} /> : (
        <View style={st.shelfIcon}><Feather name={icon ?? 'circle'} size={15} color={color.court} /></View>
      )}
      <Text numberOfLines={2} style={[st.shelfName, { fontFamily: f.bodyBold }]}>{name}</Text>
      <Text numberOfLines={1} style={[st.shelfSub, { fontFamily: f.body }]}>{subtitle}</Text>
    </>
  );
  return onPress ? (
    <Pressable style={[st.shelfCard, shadow.card]} onPress={onPress}>{body}</Pressable>
  ) : (
    <View style={[st.shelfCard, shadow.card]}>{body}</View>
  );
}

function CoachShelfCard({ coach, onPress, onContact }: { coach: CoachDirectoryEntry; onPress: () => void; onContact: () => void; }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const sportLabel = coach.sportsCoached.map((sc) => t(SPORT_CONFIGS.find((c) => c.id === sc.sport)!.nameKey)).join(' · ');
  return (
    <Pressable style={[st.shelfCard, shadow.card]} onPress={onPress}>
      <Avatar initials={coach.initials} tone={coach.tone} size={34} />
      <Text numberOfLines={1} style={[st.shelfName, { fontFamily: f.bodyBold }]}>{coach.name}</Text>
      <Text numberOfLines={1} style={[st.shelfSub, { fontFamily: f.body }]}>{sportLabel}</Text>
      <Pressable style={st.contactBtnSmall} onPress={onContact}>
        <Text style={[st.contactBtnText, { fontFamily: f.bodyBold }]}>{t('contact_btn')}</Text>
      </Pressable>
    </Pressable>
  );
}

function PartnerShelfCard({ request, onApply }: { request: PartnerRequest; onApply: () => void; }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const myId = useAuthStore((s) => s.user?.id) ?? '';
  const date = slotDate(request.dayOffset, request.hour);
  const applied = request.applicantIds.includes(myId);
  return (
    <View style={[st.shelfCard, st.shelfCardWide, shadow.card]}>
      <Text numberOfLines={1} style={[st.shelfName, { fontFamily: f.bodyBold }]}>
        {t(SPORT_CONFIGS.find((c) => c.id === request.sport)!.nameKey)} · {t(request.format === 'singles' ? 'format_singles' : 'format_doubles')}
      </Text>
      <Text numberOfLines={1} style={[st.shelfSub, { fontFamily: f.body }]}>
        {fmtDate(date, { weekday: 'short', day: 'numeric', month: 'short' })} · {fmtDate(date, { hour: '2-digit', minute: '2-digit', hour12: false })}
      </Text>
      <Pressable style={[st.applyBtn, applied && st.applyBtnOn]} onPress={onApply} disabled={applied}>
        <Text style={[st.applyBtnText, { fontFamily: f.bodyBold }, applied && st.applyBtnTextOn]}>{applied ? t('applied_label') : t('apply_btn')}</Text>
      </Pressable>
    </View>
  );
}

/* ------------------------------------------------------------------ */
function SearchSection({ title, count, onSeeAll, children }: {
  title: string; count: number; onSeeAll: () => void; children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  if (count === 0) return null;
  return (
    <View style={{ marginBottom: space.sm }}>
      <View style={st.sectionHead}>
        <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{title}</Text>
        {count > 3 ? (
          <Pressable onPress={onSeeAll}><Text style={[st.seeAll, { fontFamily: f.bodyBold }]}>{t('see_all')}</Text></Pressable>
        ) : null}
      </View>
      <View style={{ gap: space.sm }}>{children}</View>
    </View>
  );
}

function CoachRow({ coach, onPress, onContact }: { coach: CoachDirectoryEntry; onPress: () => void; onContact: () => void; }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const sportLabel = coach.sportsCoached.map((sc) => t(SPORT_CONFIGS.find((c) => c.id === sc.sport)!.nameKey)).join(' · ');
  return (
    <ResultRow
      initials={coach.initials} tone={coach.tone} name={coach.name} coach
      subtitle={`${sportLabel} · ${coach.city}`}
      onPress={onPress}
      action={
        <Pressable style={st.contactBtn} onPress={onContact}>
          <Text style={[st.contactBtnText, { fontFamily: f.bodyBold }]}>{t('contact_btn')}</Text>
        </Pressable>
      }
    />
  );
}

function PartnerRequestRow({ request, onApply, onSimulateApplicant, onAccept }: {
  request: PartnerRequest; onApply: () => void; onSimulateApplicant: () => void; onAccept: (applicantId: string) => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const myId = useAuthStore((s) => s.user?.id) ?? '';
  const creator = findPerson(request.creatorId);
  const applied = request.applicantIds.includes(myId);
  const mine = request.creatorId === myId;
  const pendingApplicants = request.applicantIds.filter((id) => !request.acceptedIds.includes(id));
  const date = slotDate(request.dayOffset, request.hour);
  return (
    <Card>
      <View style={st.prBody}>
        <Text style={[st.prTitle, { fontFamily: f.bodyBold }]}>
          {t(request.format === 'singles' ? 'format_singles' : 'format_doubles')} · {t(SPORT_CONFIGS.find((c) => c.id === request.sport)!.nameKey)}
        </Text>
        <Text style={[st.prSub, { fontFamily: f.body }]}>
          {creator ? `${creator.name} · ` : ''}{fmtDate(date, { weekday: 'short', day: 'numeric', month: 'short' })} · {fmtDate(date, { hour: '2-digit', minute: '2-digit', hour12: false })}
        </Text>
        <Text style={[st.prSub, { fontFamily: f.body }]}>
          {fmtNum(request.levelMin, { minimumFractionDigits: 1 })}–{fmtNum(request.levelMax, { minimumFractionDigits: 1 })} · {t('players_needed_label', { n: fmtNum(request.playersNeeded - request.acceptedIds.length) })}
        </Text>

        {mine && request.status === 'open' ? (
          <View style={{ marginTop: space.sm, gap: space.sm }}>
            {pendingApplicants.map((applicantId) => {
              const applicant = findPerson(applicantId);
              if (!applicant) return null;
              return (
                <View key={applicantId} style={st.applicantRow}>
                  <Text style={[st.applicantName, { fontFamily: f.bodyMed }]}>{applicant.name}</Text>
                  <Pressable style={st.acceptBtn} onPress={() => onAccept(applicantId)}>
                    <Text style={[st.acceptBtnText, { fontFamily: f.bodyBold }]}>{t('accept_btn')}</Text>
                  </Pressable>
                </View>
              );
            })}
            <Pressable style={[st.applyBtn, st.applyBtnOn, { marginTop: 0 }]} onPress={onSimulateApplicant}>
              <Text style={[st.applyBtnText, { fontFamily: f.bodyBold, color: color.ink2 }]}>{t('sim_applicant_btn')}</Text>
            </Pressable>
          </View>
        ) : request.status === 'open' ? (
          <Pressable style={[st.applyBtn, applied && st.applyBtnOn]} onPress={onApply} disabled={applied}>
            <Text style={[st.applyBtnText, { fontFamily: f.bodyBold }, applied && st.applyBtnTextOn]}>{applied ? t('applied_label') : t('apply_btn')}</Text>
          </Pressable>
        ) : (
          <Text style={[st.prFilled, { fontFamily: f.bodyMed }]}>{t('request_filled')}</Text>
        )}
      </View>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
const st = StyleSheet.create({
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    backgroundColor: color.card, borderWidth: 1, borderColor: color.line,
    borderRadius: radius.card, paddingHorizontal: space.md, paddingVertical: 12, marginBottom: space.md,
  },
  searchInput: { flex: 1, fontSize: 14, padding: 0 },

  row: {
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    backgroundColor: color.card, borderRadius: radius.card, padding: space.md,
  },
  iconAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.courtSoft, alignItems: 'center', justifyContent: 'center' },
  rowName: { fontSize: 13.5, color: color.ink, flexShrink: 1 },
  rowSub: { fontSize: 12, color: color.ink3, marginTop: 2 },

  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: space.sm },
  sectionTitle: { fontSize: 13, color: color.ink2 },
  seeAll: { fontSize: 12.5, color: color.court },

  emptyBox: { backgroundColor: color.card, borderWidth: 1, borderColor: color.line, borderStyle: 'dashed', borderRadius: radius.card, padding: space.lg, marginTop: space.sm },
  emptyText: { fontSize: 13.5, color: color.ink2, lineHeight: 20 },

  filterLabel: { fontSize: 12, color: color.ink2, marginBottom: space.sm },

  backRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: space.md },
  backText: { fontSize: 17, color: color.ink },

  contactBtn: { backgroundColor: color.court, borderRadius: radius.chip, paddingVertical: 8, paddingHorizontal: 12 },
  contactBtnText: { fontSize: 12, color: color.white },

  prBody: { padding: space.md },
  prTitle: { fontSize: 13.5, color: color.ink },
  prSub: { fontSize: 12, color: color.ink3, marginTop: 3 },
  prFilled: { fontSize: 12, color: color.ink3, marginTop: space.sm },
  applyBtn: { alignSelf: 'flex-start', backgroundColor: color.court, borderRadius: radius.chip, paddingVertical: 8, paddingHorizontal: 14, marginTop: space.sm },
  applyBtnOn: { backgroundColor: color.paper, borderWidth: 1, borderColor: color.line },
  applyBtnText: { fontSize: 12.5, color: color.white },
  applyBtnTextOn: { color: color.ink2 },

  shelfCard: {
    width: 140, backgroundColor: color.card, borderWidth: 1, borderColor: color.line,
    borderRadius: radius.module, padding: space.md, gap: 6,
  },
  shelfCardWide: { width: 190 },
  shelfIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: color.courtSoft, alignItems: 'center', justifyContent: 'center' },
  shelfName: { fontSize: 12.5, color: color.ink, lineHeight: 16 },
  shelfSub: { fontSize: 11, color: color.ink3 },
  contactBtnSmall: { backgroundColor: color.court, borderRadius: radius.chip, paddingVertical: 6, paddingHorizontal: 10, alignSelf: 'flex-start', marginTop: 2 },

  applicantRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: color.paper, borderRadius: radius.module, paddingVertical: space.sm, paddingHorizontal: space.md,
  },
  applicantName: { fontSize: 12.5, color: color.ink },
  acceptBtn: { backgroundColor: color.court, borderRadius: radius.chip, paddingVertical: 6, paddingHorizontal: 12 },
  acceptBtnText: { fontSize: 12, color: color.white },
});
