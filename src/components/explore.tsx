/**
 * Rally Explore — Stage 5 domain file (v2 doc §5: search + discovery
 * merged; v2.1 doc §3: Coaches section/shelf). Universal search bar +
 * sectioned results + per-section "see all" filters live here; the
 * zero-state shelves and Partner Finder browse UI get APPENDED in the
 * same file per project workflow. Mock index typed with src/types/engine.ts
 * shapes. Sport is configuration — every sport-aware bit here iterates
 * SPORT_CONFIGS, never branches on a literal sport id.
 *
 * Roadmap V2 B11 (2026-08-02) — the row/card/shelf presentational
 * components (and `SPORT_CONFIGS` itself) moved to the new
 * `explore-cards.tsx`, this file's own multi-file-per-domain sibling
 * (same precedent `feed.tsx`/`feed-cards.tsx` already established) — this
 * file now owns just `ExploreScreen`'s own orchestration (search/filter
 * state, data fetching, the three render modes). `SPORT_CONFIGS` is
 * re-exported below unchanged, so every external `import { SPORT_CONFIGS }
 * from '@/components/explore'` needed zero changes.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Chip, useFonts2 } from '@/components/ui';
import {
  SPORT_CONFIGS, ResultRow, SearchBar, FilterRow, Shelf, ShelfCard, CoachShelfCard,
  PartnerShelfCard, SearchSection, CoachRow, PartnerRequestRow,
} from '@/components/explore-cards';
import { color, radius, space } from '@/theme/tokens';
import { currentLocale, fmtDate, fmtNum, LOCALES } from '@/i18n';
import { LanguageCode, SportId } from '@/types/engine';
import { findPerson, slotDate, useChatStore } from '@/store/chat';
import { useAuthStore } from '@/store/auth';
import { useCommunitySearchQuery } from '@/queries/community';
import { useVenuesQuery } from '@/queries/venues';
import { useDiscoverCompetitionsQuery } from '@/queries/discover-competitions';
import { useDiscoverEventsQuery } from '@/queries/discover-events';
import {
  useAcceptPartnerRequestMutation, useApplyPartnerRequestMutation, useCancelPartnerRequestMutation,
  usePartnerRequestsQuery, useRemovePartnerRequestParticipantMutation, useWithdrawPartnerRequestMutation,
} from '@/queries/partner-requests';
import { searchUsers } from '@/store/social';
import { searchCoaches } from '@/store/coach';
import { CoachDirectoryEntry, UserSearchResult, WirePartnerRequest } from '@/api/types';

export { SPORT_CONFIGS };

/** Mock "my level" per sport — used to filter "Needs a partner" to
 *  requests roughly matching the viewer, and coach/player level chips. */
const MY_LEVEL: Record<SportId, number> = { tennis: 4.5, padel: 3.5, pickleball: 3 };

/* ------------------------------------------------------------------ */
/* Players/Coaches are real backend data as of B8 (Roadmap V2) — see    */
/* the fetch effects in ExploreScreen below (searchUsers/searchCoaches, */
/* @/store/social + @/store/coach). Everything else in this section     */
/* stays mock — names/bios/cities are UGC → never localized.            */
/* ------------------------------------------------------------------ */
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
 *  the viewer's own `User.city`, not a real distance radius. Venues joined
 *  this bucket set once a real Venue directory shipped (Roadmap V2
 *  follow-up) — same city-string strategy, its `city` field is real UGC
 *  now, not a fabricated distance. Events keeps the mock DISTANCE_BUCKETS
 *  below (still out of scope — no backend Event search/list endpoint
 *  exists yet). */
const CITY_BUCKETS = [
  { key: 'city_nearby' },
  { key: 'fmt_all' },
] as const;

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

  // Roadmap V2 follow-up — real Partner Finder (previously fully local/
  // simulated, see src/store/chat.ts's doc comment). `simulateApplicant`
  // had no real-world equivalent and is gone, not ported.
  const { data: partnerRequests = [] } = usePartnerRequestsQuery();
  const applyMutation = useApplyPartnerRequestMutation();
  const acceptMutation = useAcceptPartnerRequestMutation();
  const withdrawMutation = useWithdrawPartnerRequestMutation();
  const removeMutation = useRemovePartnerRequestParticipantMutation();
  const cancelMutation = useCancelPartnerRequestMutation();
  const applyToPartnerRequest = (requestId: string) => applyMutation.mutate(requestId);
  const acceptApplicant = (requestId: string, applicantUserId: string) => acceptMutation.mutate({ requestId, applicantUserId });
  const withdrawFromPartnerRequest = (requestId: string) => withdrawMutation.mutate(requestId);
  const removeParticipant = (requestId: string, targetUserId: string) => removeMutation.mutate({ requestId, targetUserId });
  const cancelPartnerRequest = (requestId: string) => cancelMutation.mutate(requestId);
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
  // Roadmap V2 follow-up — real Venue directory (previously a hardcoded
  // mock), same server-search + client-side city-bucket filter shape as
  // Clubs above.
  const { data: realVenues = [] } = useVenuesQuery(debounced.trim() || undefined);
  // Roadmap V2 follow-up — real competition discovery (previously a
  // hardcoded 3-item mock whose "onPress" didn't even deep-link into the
  // specific competition, just the tab).
  const { data: discoverCompetitions = [] } = useDiscoverCompetitionsQuery({ q: debounced.trim() || undefined });
  // Roadmap V2 follow-up — real event discovery (previously a hardcoded
  // 3-item mock with fabricated distances).
  const { data: discoverEvents = [] } = useDiscoverEventsQuery({ q: debounced.trim() || undefined });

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
  const matchCompetitions = discoverCompetitions; // already server-filtered by `q=` above
  const matchClubs = communityResults; // already server-filtered by `search=` above
  const matchEvents = discoverEvents; // already server-filtered by `q=` above
  const matchVenues = realVenues; // already server-filtered by `q=` above
  const matchPartners = partnerRequests.filter((r) => {
    return localeIncludes(r.creator.name, q, tag) || localeIncludes(t(`sport_${r.sportId}`), q, tag);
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

  const onApply = (request: WirePartnerRequest) => applyToPartnerRequest(request.id);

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
        {(activeSection === 'players' || activeSection === 'coaches' || activeSection === 'venues') ? (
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
                  subtitle={`${t(SPORT_CONFIGS.find((sc) => sc.id === shown.sport)!.nameKey)} · ${fmtNum(shown.level, { minimumFractionDigits: 1 })}${p.city ? ` · ${p.city}` : ''}`}
                  onPress={() => router.push({ pathname: '/profile/[userId]', params: { userId: p.id } })} />
              );
            })}
          {activeSection === 'coaches' && matchCoaches
            .filter((c) => matchesAnySport(c.sportsCoached) && withinCity(c.city) && matchesLang(c.languages))
            .map((c) => <CoachRow key={c.id} coach={c} onPress={() => router.push({ pathname: '/coach/[id]', params: { id: c.id } })} onContact={() => onContactCoach(c)} />)}
          {activeSection === 'competitions' && matchCompetitions.filter((c) => matchesSport(c.sportId as SportId)).map((c) => (
            <ResultRow key={c.id} icon="award" name={c.name}
              subtitle={`${t(`sport_${c.sportId}`)} · ${t(`fmt_engine_${c.formatType}`)}`}
              onPress={() => router.push({ pathname: '/competition/[id]', params: { id: c.id } })} />
          ))}
          {activeSection === 'clubs' && matchClubs.filter((c) => c.sports.some(matchesSport)).map((c) => (
            <ResultRow key={c.id} icon="home" name={c.name}
              subtitle={c.sports.map((sp) => t(`sport_${sp}`)).join(' · ')}
              onPress={() => router.push({ pathname: '/community/[id]', params: { id: c.id } })} />
          ))}
          {activeSection === 'events' && matchEvents
            .filter((e) => (e.sportId ? matchesSport(e.sportId as SportId) : sportFilter === 'fmt_all'))
            .map((e) => (
              <ResultRow key={e.id} icon="calendar" name={e.title}
                subtitle={[
                  e.sportId ? t(SPORT_CONFIGS.find((sc) => sc.id === e.sportId)?.nameKey ?? '') : null,
                  fmtDate(new Date(e.startAt), { weekday: 'short', day: 'numeric', month: 'short' }),
                ].filter(Boolean).join(' · ')} />
            ))}
          {activeSection === 'venues' && matchVenues.filter((v) => withinCity(v.city ?? '')).map((v) => (
            <ResultRow key={v.id} icon="map-pin" name={v.name}
              subtitle={`${v.city ?? ''} · ${fmtNum(v.courts.length)} ${t('courts_label')}`} />
          ))}
          {activeSection === 'partners' && matchPartners.filter((r) => matchesSport(r.sportId as SportId)).map((r) => (
            <PartnerRequestRow key={r.id} request={r} onApply={() => onApply(r)}
              onAccept={(applicantUserId) => acceptApplicant(r.id, applicantUserId)}
              onWithdraw={() => withdrawFromPartnerRequest(r.id)}
              onRemove={(targetUserId) => removeParticipant(r.id, targetUserId)}
              onCancel={() => cancelPartnerRequest(r.id)} />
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
                    subtitle={`${t(SPORT_CONFIGS.find((sc) => sc.id === shown.sport)!.nameKey)} · ${fmtNum(shown.level, { minimumFractionDigits: 1 })}${p.city ? ` · ${p.city}` : ''}`}
                    onPress={() => router.push({ pathname: '/profile/[userId]', params: { userId: p.id } })} />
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
                  subtitle={`${t(`sport_${c.sportId}`)} · ${t(`fmt_engine_${c.formatType}`)}`}
                  onPress={() => router.push({ pathname: '/competition/[id]', params: { id: c.id } })} />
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
                <ResultRow key={e.id} icon="calendar" name={e.title}
                  subtitle={[
                    e.sportId ? t(SPORT_CONFIGS.find((sc) => sc.id === e.sportId)?.nameKey ?? '') : null,
                    fmtDate(new Date(e.startAt), { weekday: 'short', day: 'numeric', month: 'short' }),
                  ].filter(Boolean).join(' · ')} />
              ))}
            </SearchSection>
            <SearchSection title={t('search_venues')} count={matchVenues.length} onSeeAll={() => setActiveSection('venues')}>
              {matchVenues.slice(0, 3).map((v) => (
                <ResultRow key={v.id} icon="map-pin" name={v.name} subtitle={`${v.city ?? ''} · ${fmtNum(v.courts.length)} ${t('courts_label')}`} />
              ))}
            </SearchSection>
            <SearchSection title={t('search_partner_requests')} count={matchPartners.length} onSeeAll={() => setActiveSection('partners')}>
              {matchPartners.slice(0, 3).map((r) => (
                <PartnerRequestRow key={r.id} request={r} onApply={() => onApply(r)}
                  onAccept={(applicantUserId) => acceptApplicant(r.id, applicantUserId)}
                  onWithdraw={() => withdrawFromPartnerRequest(r.id)}
                  onRemove={(targetUserId) => removeParticipant(r.id, targetUserId)}
                  onCancel={() => cancelPartnerRequest(r.id)} />
              ))}
            </SearchSection>
          </>
        )}
      </View>
    );
  }

  /* ---- zero-state: discovery shelves (v2 doc §5) ---- */
  const needsPartner = partnerRequests.filter((r) => {
    const sportId = r.sportId as SportId;
    return r.status === 'open' && r.creator.id !== myId && r.levelMin <= MY_LEVEL[sportId] && r.levelMax >= MY_LEVEL[sportId];
  });
  const openRegistration = discoverCompetitions;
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
              subtitle={`${t(`sport_${c.sportId}`)} · ${t(`fmt_engine_${c.formatType}`)}`}
              onPress={() => router.push({ pathname: '/competition/[id]', params: { id: c.id } })} />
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
const st = StyleSheet.create({
  emptyBox: { backgroundColor: color.card, borderWidth: 1, borderColor: color.line, borderStyle: 'dashed', borderRadius: radius.card, padding: space.lg, marginTop: space.sm },
  emptyText: { fontSize: 13.5, color: color.ink2, lineHeight: 20 },

  filterLabel: { fontSize: 12, color: color.ink2, marginBottom: space.sm },

  backRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: space.md },
  backText: { fontSize: 17, color: color.ink },
});
