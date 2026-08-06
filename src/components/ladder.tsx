/**
 * Rally LadderView — Stage 7.5 deliverable 4b. Real renderer: takes
 * `{competitionId, stageId}` instead of reading module-level mock
 * constants, backed by src/store/competitions.ts (`GET
 * /competitions/:id`). Segmented control (Rankings live, Matches/Stats/
 * Calendar are stubs, unchanged from Stage 3).
 *
 * Two things the mock had that the real backend has no data for, dropped
 * rather than faked:
 *  - Rank movement/trend and recent W/L "form" dots — `StandingEntry` is a
 *    current-snapshot row (`rank`, `points`, `record.{wins,losses}`), no
 *    rank-history table exists anywhere on the backend. Movement always
 *    renders flat; the form-dots column is simply empty (no fabricated
 *    trend data).
 *  - The 6-week rank sparkline (`RANK_TREND`) — same reason, dropped
 *    outright, nothing to chart.
 *
 * New: a real challenge-issuing affordance on challengeable rows — this is
 * the "real ladder Entry data" this file's rewrite was FOR (deliverable 3
 * deferred `createChallenge` here specifically because a real Challenge
 * needs a real Stage/Entry, which only exists once this file reads real
 * data). `GET /stages/:id/challengeable` drives which rows show the
 * button, matching the backend's own reach/cooldown/rematch rules exactly
 * — no client-side reimplementation of that logic.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Avatar, Card, initialsFromName, LtrRow, SegmentedControl, StagePlaceholder, toneFromSeed, useFonts2 } from '@/components/ui';
import { CharterDocument } from '@/components/charter';
import { color, radius, space } from '@/theme/tokens';
import { fmtDate, fmtNum, useIsRTL } from '@/i18n';
import { Entry, Fixture, StandingEntry } from '@/api/types';
import { useAuthStore } from '@/store/auth';
import { useCompetitionsStore } from '@/store/competitions';
import { useToastStore } from '@/store/toast';
import { VENUES } from '@/store/chat';

type Movement = { dir: 'up' | 'down' | 'flat'; n: number };
const FLAT: Movement = { dir: 'flat', n: 0 };

interface LadderStanding {
  entryId: string;
  rank: number;
  movement: Movement; // always flat — see file header
  wins: number;
  losses: number;
  form: Array<'W' | 'L'>; // always empty — see file header
  points: number;
}

function toLadderStanding(se: StandingEntry): LadderStanding {
  return {
    entryId: se.entryId,
    rank: se.rank,
    movement: FLAT,
    wins: se.record?.wins ?? 0,
    losses: se.record?.losses ?? 0,
    form: [],
    points: se.points,
  };
}

/* ------------------------------------------------------------------ */
/* Movement badge — kept for a future rank-history backend addition;    */
/* always renders "flat" today (see file header).                      */
/* ------------------------------------------------------------------ */
function MovementIcon({ movement }: { movement: Movement }) {
  if (movement.dir === 'flat') return <Feather name="minus" size={13} color={color.ink3} />;
  return (
    <LtrRow style={{ alignItems: 'center', gap: 1 }}>
      <Feather name={movement.dir === 'up' ? 'arrow-up' : 'arrow-down'} size={13} color={movement.dir === 'up' ? color.win : color.loss} />
      <Text style={[st.moveNum, { color: movement.dir === 'up' ? color.win : color.loss }]}>{fmtNum(movement.n)}</Text>
    </LtrRow>
  );
}

/* ------------------------------------------------------------------ */
/* Hero                                                                 */
/* ------------------------------------------------------------------ */
function LadderHero({ name, sportId, entryCount, you }: {
  name: string; sportId: string; entryCount: number; you: LadderStanding | undefined;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <Card>
      <View style={st.heroTop}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[st.heroTitle, { fontFamily: f.display }]} numberOfLines={2}>{name}</Text>
          <Text style={[st.heroMeta, { fontFamily: f.body }]}>
            {t(`sport_${sportId}`)} · {t('players_count', { n: fmtNum(entryCount) })}
          </Text>
        </View>
      </View>

      {you ? (
        <View style={st.heroBottom}>
          <View style={{ flex: 1 }}>
            <Text style={[st.yourRankLabel, { fontFamily: f.bodyMed }]}>{t('your_rank')}</Text>
            <LtrRow style={{ alignItems: 'baseline', gap: 8 }}>
              <Text style={st.yourRankNum}>{fmtNum(you.rank)}</Text>
              <MovementIcon movement={you.movement} />
            </LtrRow>
            <Text style={[st.moveCaption, { fontFamily: f.body }]}>{t('no_move')}</Text>
          </View>
        </View>
      ) : null}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Rankings                                                             */
/* ------------------------------------------------------------------ */
function RankingsHeader() {
  const { t } = useTranslation();
  const f = useFonts2();
  const rtl = useIsRTL();
  return (
    <View style={st.colHead}>
      <Text style={[st.colHeadText, st.colRank, { fontFamily: f.bodyMed }]}>#</Text>
      <Text style={[st.colHeadText, { flex: 1, fontFamily: f.bodyMed }]}>{t('col_player')}</Text>
      <Text style={[st.colHeadText, st.colForm, { fontFamily: f.bodyMed }]}>{t('col_form')}</Text>
      <Text style={[st.colHeadText, st.colPts, { fontFamily: f.bodyMed, textAlign: rtl ? 'left' : 'right' }]}>
        {t('col_pts')}
      </Text>
    </View>
  );
}

function RankRowItem({ standing, entry, isYou, challengeable, onChallenge }: {
  standing: LadderStanding; entry: Entry; isYou: boolean; challengeable: boolean; onChallenge: () => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const rtl = useIsRTL();
  const router = useRouter();
  const name = entry.name ?? '—';
  const initials = initialsFromName(name);
  const tone = toneFromSeed(entry.id);
  // Player-type entries only (pairs/teams have multiple members — no
  // per-member profile disambiguation UI this stage, so they just don't
  // navigate). The single-player case is real Stage 7.5 deliverable 5b
  // work: this is the first place in the app with a real userId handy to
  // link to the new other-user profile route.
  const profileUserId = entry.type === 'player' ? entry.memberUserIds[0] : undefined;

  const row = (
    <View style={[st.row, isYou && st.rowYou]}>
      <View style={st.colRank}>
        <Text style={[st.rankNum, { color: isYou ? color.court : color.ink }]}>{fmtNum(standing.rank)}</Text>
        <MovementIcon movement={standing.movement} />
      </View>
      <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <Avatar initials={initials} tone={tone} size={34} ring={isYou ? 'court' : undefined} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text numberOfLines={1} style={[st.rowName, { fontFamily: f.bodyBold }]}>{name}</Text>
            {isYou ? (
              <View style={st.youTag}>
                <Text style={[st.youTagText, { fontFamily: f.bodyBold }]}>{t('you_tag')}</Text>
              </View>
            ) : null}
          </View>
          <LtrRow>
            <Text style={st.wl}>{fmtNum(standing.wins)}–{fmtNum(standing.losses)}</Text>
          </LtrRow>
        </View>
      </View>
      {challengeable ? (
        // Player Connection & Game Discovery v1 §8 — labeled distinctly from
        // the new profile-level "Challenge" (Friendly Match) button so the
        // two entry points are never confused; this one stays scoped to a
        // real shared ladder Stage Entry, unchanged otherwise.
        <Pressable style={st.challengeBtn} onPress={onChallenge} hitSlop={8}>
          <Text style={[st.challengeBtnText, { fontFamily: f.bodyBold }]}>{t('ladder_challenge_btn')}</Text>
        </Pressable>
      ) : (
        <>
          <View style={[st.colForm, { flexDirection: 'row', gap: 3 }]}>
            {standing.form.map((r, i) => (
              <View key={i} style={[st.formDot, { backgroundColor: r === 'W' ? color.win : color.loss }]} />
            ))}
          </View>
          <Text style={[st.pts, st.colPts, { textAlign: rtl ? 'left' : 'right' }]}>{fmtNum(standing.points)}</Text>
        </>
      )}
    </View>
  );

  if (!profileUserId || isYou) return row;
  return (
    <Pressable onPress={() => router.push({ pathname: '/profile/[userId]', params: { userId: profileUserId } })}>
      {row}
    </Pressable>
  );
}

function Rankings({ standings, entries, youEntryId, challengeableIds, onChallenge }: {
  standings: LadderStanding[]; entries: Entry[]; youEntryId: string | undefined;
  challengeableIds: string[]; onChallenge: (targetEntryId: string) => void;
}) {
  return (
    <Card>
      <View style={{ padding: space.md }}>
        <RankingsHeader />
        {standings.map((standing) => {
          const entry = entries.find((e) => e.id === standing.entryId);
          if (!entry) return null;
          return (
            <RankRowItem
              key={standing.entryId}
              standing={standing}
              entry={entry}
              isYou={standing.entryId === youEntryId}
              challengeable={challengeableIds.includes(standing.entryId)}
              onChallenge={() => onChallenge(standing.entryId)}
            />
          );
        })}
      </View>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Upcoming matches                                                     */
/* ------------------------------------------------------------------ */
function UpcomingMatches({ fixtures, entries, youEntryId }: {
  fixtures: Fixture[]; entries: Entry[]; youEntryId: string | undefined;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const upcoming = fixtures.filter((fx) =>
    fx.status === 'scheduled' && fx.scheduledAt
    && (fx.entryAId === youEntryId || fx.entryBId === youEntryId),
  );
  if (upcoming.length === 0) return null;
  return (
    <>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{t('upcoming_matches')}</Text>
      <Card>
        <View style={{ padding: space.md, gap: space.md }}>
          {upcoming.map((fixture, i) => {
            const opponentId = fixture.entryAId === youEntryId ? fixture.entryBId : fixture.entryAId;
            const opponent = entries.find((e) => e.id === opponentId);
            const venue = VENUES.find((v) => v.id === fixture.venueId);
            const name = opponent?.name ?? '—';
            return (
              <View key={fixture.id} style={[st.upRow, i > 0 && st.upRowDivider]}>
                <Avatar initials={initialsFromName(name)} tone={toneFromSeed(opponentId ?? fixture.id)} size={38} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={[st.upName, { fontFamily: f.bodyBold }]}>
                    {t('vs')} {name}
                  </Text>
                  <Text numberOfLines={1} style={[st.upVenue, { fontFamily: f.body }]}>
                    {venue?.name ?? fixture.venueId}{fixture.court ? ` · ${fixture.court}` : ''}
                  </Text>
                </View>
                <LtrRow style={{ alignItems: 'center' }}>
                  <Text style={st.upDate}>
                    {fmtDate(new Date(fixture.scheduledAt!), { day: '2-digit', month: 'short' })}
                  </Text>
                </LtrRow>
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
const SEGMENTS = ['rankings', 'matches', 'stats', 'calendar', 'info'] as const;
type Segment = (typeof SEGMENTS)[number];

export function LadderView({ competitionId, stageId }: { competitionId: string; stageId: string }) {
  const { t } = useTranslation();
  const [segment, setSegment] = useState<Segment>('rankings');
  const viewerUserId = useAuthStore((s) => s.user?.id);
  const competition = useCompetitionsStore((s) => s.byId[competitionId]);
  const fetchCompetition = useCompetitionsStore((s) => s.fetchCompetition);
  const challengeableByStage = useCompetitionsStore((s) => s.challengeableByStage);
  const fetchChallengeable = useCompetitionsStore((s) => s.fetchChallengeable);
  const issueChallenge = useCompetitionsStore((s) => s.issueChallenge);
  const charter = useCompetitionsStore((s) => s.charterByCompetitionId[competitionId]);
  const fetchCharter = useCompetitionsStore((s) => s.fetchCharter);

  useEffect(() => {
    fetchCompetition(competitionId).catch(() => {});
  }, [competitionId, fetchCompetition]);

  // v2.3 §3 — the Info segment is the charter's in-app renderer (the
  // other renderer, app/charter-render/[competitionId].tsx, is the bot's
  // headless PDF target). Fetched lazily on first selecting the segment,
  // same "expand and fetch" pattern as fetchChallengeable above.
  useEffect(() => {
    if (segment === 'info' && !charter) fetchCharter(competitionId).catch(() => {});
  }, [segment, charter, competitionId, fetchCharter]);

  const stage = competition?.stages.find((s) => s.id === stageId);
  const youEntry = useMemo(
    () => stage?.entries.find((e) => viewerUserId && e.memberUserIds.includes(viewerUserId)),
    [stage, viewerUserId],
  );

  useEffect(() => {
    if (stageId && youEntry) fetchChallengeable(stageId, youEntry.id).catch(() => {});
  }, [stageId, youEntry, fetchChallengeable]);

  if (!competition || !stage) return null;

  const standings = [...stage.standingEntries].sort((a, b) => a.rank - b.rank).map(toLadderStanding);
  const you = youEntry ? standings.find((s) => s.entryId === youEntry.id) : undefined;
  const challengeableIds = youEntry ? (challengeableByStage[`${stageId}:${youEntry.id}`] ?? []) : [];

  const onChallenge = (targetEntryId: string) => {
    if (!youEntry) return;
    const targetName = stage.entries.find((e) => e.id === targetEntryId)?.name ?? '';
    Alert.alert(t('challenge_confirm_title', { name: targetName }), undefined, [
      { text: t('danger_cancel'), style: 'cancel' },
      {
        text: t('challenge_btn'),
        onPress: () => {
          issueChallenge(stageId, youEntry.id, targetEntryId)
            .then(() => {
              useToastStore.getState().show('challenge_sent_toast', 'info');
              // Re-fetch: issuing this challenge may make other rows
              // non-challengeable too (maxConcurrentChallengesPerPlayer).
              return fetchChallengeable(stageId, youEntry.id);
            })
            .catch(() => {});
        },
      },
    ]);
  };

  return (
    <View>
      <LadderHero name={competition.name} sportId={competition.sportId} entryCount={stage.entries.length} you={you} />
      <SegmentedControl
        segments={SEGMENTS.map((s) => ({ key: s, label: t(`seg_${s}`) }))}
        active={segment}
        onChange={(k) => setSegment(k as Segment)}
      />
      {segment === 'rankings' ? (
        <>
          <Rankings
            standings={standings}
            entries={stage.entries}
            youEntryId={youEntry?.id}
            challengeableIds={challengeableIds}
            onChallenge={onChallenge}
          />
          <UpcomingMatches fixtures={stage.fixtures} entries={stage.entries} youEntryId={youEntry?.id} />
        </>
      ) : segment === 'info' ? (
        charter ? <CharterDocument data={charter} /> : <StagePlaceholder />
      ) : (
        <StagePlaceholder />
      )}
    </View>
  );
}

/* ------------------------------------------------------------------ */
const st = StyleSheet.create({
  heroTop: { flexDirection: 'row', padding: space.lg, paddingBottom: space.sm },
  heroTitle: { fontSize: 19, color: color.ink },
  heroMeta: { fontSize: 12.5, color: color.ink2, marginTop: 4 },

  heroBottom: {
    flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between',
    paddingHorizontal: space.lg, paddingBottom: space.lg, paddingTop: space.sm,
    borderTopWidth: 1, borderTopColor: color.line, marginTop: space.sm,
  },
  yourRankLabel: { fontSize: 11.5, color: color.ink3, textTransform: 'uppercase', letterSpacing: 0.6 },
  yourRankNum: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 34, color: color.ink, marginTop: 2 },
  moveCaption: { fontSize: 12, color: color.ink2, marginTop: 3 },
  moveNum: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 12.5 },

  colHead: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingBottom: 9, borderBottomWidth: 1, borderBottomColor: color.line, marginBottom: 6 },
  colHeadText: { fontSize: 10.5, color: color.ink3, textTransform: 'uppercase', letterSpacing: 0.5 },
  colRank: { width: 30, alignItems: 'center', gap: 2 },
  colForm: { width: 56, justifyContent: 'center' },
  colPts: { width: 52 },

  row: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 9, borderRadius: radius.module },
  rowYou: { backgroundColor: color.courtSoft, marginHorizontal: -8, paddingHorizontal: 8 },
  rankNum: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 14 },
  rowName: { fontSize: 13, color: color.ink, flexShrink: 1 },
  wl: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 11, color: color.ink3, marginTop: 1 },
  youTag: { backgroundColor: color.court, borderRadius: radius.tag, paddingVertical: 1.5, paddingHorizontal: 5 },
  youTagText: { fontSize: 8.5, color: color.white, textTransform: 'uppercase', letterSpacing: 0.4 },
  formDot: { width: 7, height: 7, borderRadius: 3.5 },
  pts: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 13, color: color.ink },
  challengeBtn: { backgroundColor: color.court, borderRadius: radius.chip, paddingVertical: 6, paddingHorizontal: 10 },
  challengeBtnText: { fontSize: 11.5, color: color.white },

  sectionTitle: { fontSize: 13, color: color.ink2, marginTop: space.md, marginBottom: 10 },
  upRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 2 },
  upRowDivider: { borderTopWidth: 1, borderTopColor: color.line, paddingTop: space.md },
  upName: { fontSize: 13.5, color: color.ink },
  upVenue: { fontSize: 12, color: color.ink3, marginTop: 2 },
  upDate: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 12.5, color: color.court },
});
