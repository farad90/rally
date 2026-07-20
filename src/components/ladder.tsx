/**
 * Rally LadderView — v2 renderer (v2 doc §2.4: "LadderView (rank rows +
 * challenge affordances — v1's ladder screen, demoted to a renderer)").
 * Mock data is modeled in Competition Engine primitives (src/types/engine.ts):
 * Entry (players), Stage (this ladder), StandingPolicy (position-swap).
 * Segmented control (Rankings live, Matches/Stats/Calendar are stubs).
 * Mock data lives in this file (per project workflow). New segments/rows
 * get APPENDED here.
 */
import React, { useState } from 'react';
import { I18nManager, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { Feather } from '@expo/vector-icons';
import { Avatar, Card, LtrRow, SegmentedControl, StagePlaceholder, useFonts2 } from '@/components/ui';
import { COMPETITION } from '@/components/feed';
import { color, radius, space } from '@/theme/tokens';
import { fmtDate, fmtNum } from '@/i18n';
import { Entry, Fixture, Stage, StandingPolicy } from '@/types/engine';

/* ------------------------------------------------------------------ */
/* Mock data — ladder/player/venue names are UGC → never localized.    */
/* Modeled as engine primitives: Entry (who), Stage (this ladder),      */
/* StandingPolicy (how it's ordered), Fixture (upcoming matches).       */
/* ------------------------------------------------------------------ */
const PLAYER_COUNT = 128;

type Movement = { dir: 'up' | 'down' | 'flat'; n: number };

/** What a position-swap StandingPolicy computes for one Entry — not
 *  itself an engine primitive, but the shape the UI renders. */
export interface LadderStanding {
  entryId: string;
  rank: number;
  movement: Movement;
  wins: number;
  losses: number;
  form: Array<'W' | 'L'>;
  points: number;
}

const RANK_TREND = [11, 10, 9, 7, 5, 4]; // your rank over the last 6 weeks — lower is better

export const YOU_ENTRY_ID = 'e4';

export const ENTRIES: Entry[] = [
  { id: 'e1', type: 'player', name: 'Tomasz Sikora' },
  { id: 'e2', type: 'player', name: 'Lena Kovač' },
  { id: 'e3', type: 'player', name: 'Aisha Rahman' },
  { id: 'e4', type: 'player', name: 'Yasmin Okafor' },
  { id: 'e5', type: 'player', name: 'Marco Ruiz' },
  { id: 'e6', type: 'player', name: 'Sam Ortiz' },
  { id: 'e7', type: 'player', name: 'Elif Aydın' },
  { id: 'e8', type: 'player', name: 'Nadia Petrova' },
  { id: 'e9', type: 'player', name: 'Jon Beck' },
  { id: 'e10', type: 'player', name: 'Chidi Pham' },
];

/** Avatar initials/tone aren't part of Entry — kept as presentation-only
 *  lookup, same as the rest of the app's mock avatars. */
export const AVATAR: Record<string, { initials: string; tone: string }> = {
  e1: { initials: 'TS', tone: 'a4' }, e2: { initials: 'LK', tone: 'a2' },
  e3: { initials: 'AR', tone: 'a5' }, e4: { initials: 'YO', tone: 'a1' },
  e5: { initials: 'MR', tone: 'a3' }, e6: { initials: 'SO', tone: 'a1' },
  e7: { initials: 'EA', tone: 'a6' }, e8: { initials: 'NP', tone: 'a6' },
  e9: { initials: 'JB', tone: 'a2' }, e10: { initials: 'CP', tone: 'a3' },
};

const STANDING_POLICY: StandingPolicy = { id: 'sp1', type: 'position-swap' };

const LADDER_STAGE: Stage = {
  id: 'st1', type: 'ladder', name: COMPETITION.name,
  entryIds: ENTRIES.map((e) => e.id), standingPolicyId: STANDING_POLICY.id,
};

export const STANDINGS: LadderStanding[] = [
  { entryId: 'e1', rank: 1, movement: { dir: 'flat', n: 0 }, wins: 18, losses: 2, form: ['W', 'W', 'W', 'W', 'W'], points: 2340 },
  { entryId: 'e2', rank: 2, movement: { dir: 'up', n: 1 }, wins: 16, losses: 4, form: ['W', 'W', 'L', 'W', 'W'], points: 2205 },
  { entryId: 'e3', rank: 3, movement: { dir: 'down', n: 1 }, wins: 15, losses: 5, form: ['L', 'W', 'W', 'W', 'L'], points: 2140 },
  { entryId: 'e4', rank: 4, movement: { dir: 'up', n: 3 }, wins: 14, losses: 6, form: ['W', 'W', 'W', 'L', 'W'], points: 2080 },
  { entryId: 'e5', rank: 5, movement: { dir: 'down', n: 1 }, wins: 13, losses: 7, form: ['L', 'L', 'W', 'W', 'W'], points: 1990 },
  { entryId: 'e6', rank: 6, movement: { dir: 'up', n: 2 }, wins: 12, losses: 8, form: ['W', 'L', 'W', 'L', 'W'], points: 1915 },
  { entryId: 'e7', rank: 7, movement: { dir: 'flat', n: 0 }, wins: 11, losses: 9, form: ['W', 'W', 'L', 'L', 'W'], points: 1860 },
  { entryId: 'e8', rank: 8, movement: { dir: 'down', n: 2 }, wins: 10, losses: 10, form: ['L', 'W', 'L', 'W', 'L'], points: 1790 },
  { entryId: 'e9', rank: 9, movement: { dir: 'up', n: 1 }, wins: 9, losses: 11, form: ['L', 'L', 'W', 'L', 'W'], points: 1705 },
  { entryId: 'e10', rank: 10, movement: { dir: 'down', n: 1 }, wins: 8, losses: 12, form: ['L', 'W', 'L', 'L', 'L'], points: 1630 },
];

export const UPCOMING_FIXTURES: Fixture[] = [
  { id: 'f1', stageId: LADDER_STAGE.id, entryIds: [YOU_ENTRY_ID, 'e5'], status: 'scheduled', scheduledAt: new Date(2026, 6, 22, 18, 0).toISOString(), venueId: 'Riverside Racket Club' },
  { id: 'f2', stageId: LADDER_STAGE.id, entryIds: [YOU_ENTRY_ID, 'e6'], status: 'scheduled', scheduledAt: new Date(2026, 6, 26, 9, 30).toISOString(), venueId: 'Club Pinehurst' },
];

/* ------------------------------------------------------------------ */
/* Rank trend sparkline                                                */
/* ------------------------------------------------------------------ */
function RankSparkline({ data, width = 72, height = 30 }: { data: number[]; width?: number; height?: number }) {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = Math.max(1, max - min);
  const stepX = width / (data.length - 1);
  const points = data
    .map((v, i) => {
      const x = i * stepX;
      const y = ((v - min) / span) * (height - 6) + 3;
      return `${x},${y}`;
    })
    .join(' ');
  const lastX = (data.length - 1) * stepX;
  const lastY = ((data[data.length - 1] - min) / span) * (height - 6) + 3;
  return (
    <Svg width={width} height={height}>
      <Polyline points={points} fill="none" stroke={color.court} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={lastX} cy={lastY} r={3.5} fill={color.ball} stroke={color.court} strokeWidth={1.5} />
    </Svg>
  );
}

/* ------------------------------------------------------------------ */
/* Movement badge                                                      */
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
function LadderHero() {
  const { t } = useTranslation();
  const f = useFonts2();
  const you = STANDINGS.find((s) => s.entryId === YOU_ENTRY_ID)!;
  return (
    <Card>
      <View style={st.heroTop}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[st.heroTitle, { fontFamily: f.display }]} numberOfLines={2}>{COMPETITION.name}</Text>
          <Text style={[st.heroMeta, { fontFamily: f.body }]}>
            {t('sport_tennis')} · {t('season_summer', { year: fmtNum(2026, { useGrouping: false }) })} · {t('players_count', { n: fmtNum(PLAYER_COUNT) })}
          </Text>
        </View>
      </View>

      <View style={st.heroBottom}>
        <View style={{ flex: 1 }}>
          <Text style={[st.yourRankLabel, { fontFamily: f.bodyMed }]}>{t('your_rank')}</Text>
          <LtrRow style={{ alignItems: 'baseline', gap: 8 }}>
            <Text style={st.yourRankNum}>{fmtNum(you.rank)}</Text>
            <MovementIcon movement={you.movement} />
          </LtrRow>
          <Text style={[st.moveCaption, { fontFamily: f.body }]}>
            {you.movement.dir === 'up'
              ? t('moved_up', { n: fmtNum(you.movement.n) })
              : you.movement.dir === 'down'
                ? t('moved_down', { n: fmtNum(you.movement.n) })
                : t('no_move')}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[st.trendLabel, { fontFamily: f.bodyMed }]}>{t('rank_trend')}</Text>
          <RankSparkline data={RANK_TREND} />
        </View>
      </View>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Rankings                                                             */
/* ------------------------------------------------------------------ */
function RankingsHeader() {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <View style={st.colHead}>
      <Text style={[st.colHeadText, st.colRank, { fontFamily: f.bodyMed }]}>#</Text>
      <Text style={[st.colHeadText, { flex: 1, fontFamily: f.bodyMed }]}>{t('col_player')}</Text>
      <Text style={[st.colHeadText, st.colForm, { fontFamily: f.bodyMed }]}>{t('col_form')}</Text>
      <Text style={[st.colHeadText, st.colPts, { fontFamily: f.bodyMed }]}>{t('col_pts')}</Text>
    </View>
  );
}

function RankRowItem({ standing }: { standing: LadderStanding }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const entry = ENTRIES.find((e) => e.id === standing.entryId)!;
  const avatar = AVATAR[standing.entryId];
  const isYou = standing.entryId === YOU_ENTRY_ID;
  return (
    <View style={[st.row, isYou && st.rowYou]}>
      <View style={st.colRank}>
        <Text style={[st.rankNum, { color: isYou ? color.court : color.ink }]}>{fmtNum(standing.rank)}</Text>
        <MovementIcon movement={standing.movement} />
      </View>
      <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <Avatar initials={avatar.initials} tone={avatar.tone} size={34} ring={isYou ? 'court' : undefined} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text numberOfLines={1} style={[st.rowName, { fontFamily: f.bodyBold }]}>{entry.name}</Text>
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
      <View style={[st.colForm, { flexDirection: 'row', gap: 3 }]}>
        {standing.form.map((r, i) => (
          <View key={i} style={[st.formDot, { backgroundColor: r === 'W' ? color.win : color.loss }]} />
        ))}
      </View>
      <Text style={[st.pts, st.colPts]}>{fmtNum(standing.points)}</Text>
    </View>
  );
}

function Rankings() {
  return (
    <Card>
      <View style={{ padding: space.md }}>
        <RankingsHeader />
        {STANDINGS.map((standing) => (
          <RankRowItem key={standing.entryId} standing={standing} />
        ))}
      </View>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Upcoming matches                                                     */
/* ------------------------------------------------------------------ */
function UpcomingMatches() {
  const { t } = useTranslation();
  const f = useFonts2();
  if (UPCOMING_FIXTURES.length === 0) return null;
  return (
    <>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{t('upcoming_matches')}</Text>
      <Card>
        <View style={{ padding: space.md, gap: space.md }}>
          {UPCOMING_FIXTURES.map((fixture, i) => {
            const opponentId = fixture.entryIds.find((id) => id !== YOU_ENTRY_ID)!;
            const opponent = ENTRIES.find((e) => e.id === opponentId)!;
            const avatar = AVATAR[opponentId];
            return (
              <View key={fixture.id} style={[st.upRow, i > 0 && st.upRowDivider]}>
                <Avatar initials={avatar.initials} tone={avatar.tone} size={38} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={[st.upName, { fontFamily: f.bodyBold }]}>
                    {t('vs')} {opponent.name}
                  </Text>
                  <Text numberOfLines={1} style={[st.upVenue, { fontFamily: f.body }]}>{fixture.venueId}</Text>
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
const SEGMENTS = ['rankings', 'matches', 'stats', 'calendar'] as const;
type Segment = (typeof SEGMENTS)[number];

export function LadderView() {
  const { t } = useTranslation();
  const [segment, setSegment] = useState<Segment>('rankings');
  return (
    <View>
      <LadderHero />
      <SegmentedControl
        segments={SEGMENTS.map((s) => ({ key: s, label: t(`seg_${s}`) }))}
        active={segment}
        onChange={(k) => setSegment(k as Segment)}
      />
      {segment === 'rankings' ? (
        <>
          <Rankings />
          <UpcomingMatches />
        </>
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
  trendLabel: { fontSize: 11, color: color.ink3, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 },

  colHead: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingBottom: 9, borderBottomWidth: 1, borderBottomColor: color.line, marginBottom: 6 },
  colHeadText: { fontSize: 10.5, color: color.ink3, textTransform: 'uppercase', letterSpacing: 0.5 },
  colRank: { width: 30, alignItems: 'center', gap: 2 },
  colForm: { width: 56, justifyContent: 'center' },
  colPts: { width: 52, textAlign: I18nManager.isRTL ? 'left' : 'right' },

  row: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 9, borderRadius: radius.module },
  rowYou: { backgroundColor: color.courtSoft, marginHorizontal: -8, paddingHorizontal: 8 },
  rankNum: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 14 },
  rowName: { fontSize: 13, color: color.ink, flexShrink: 1 },
  wl: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 11, color: color.ink3, marginTop: 1 },
  youTag: { backgroundColor: color.court, borderRadius: radius.tag, paddingVertical: 1.5, paddingHorizontal: 5 },
  youTagText: { fontSize: 8.5, color: color.white, textTransform: 'uppercase', letterSpacing: 0.4 },
  formDot: { width: 7, height: 7, borderRadius: 3.5 },
  pts: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 13, color: color.ink },

  sectionTitle: { fontSize: 13, color: color.ink2, marginTop: space.md, marginBottom: 10 },
  upRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 2 },
  upRowDivider: { borderTopWidth: 1, borderTopColor: color.line, paddingTop: space.md },
  upName: { fontSize: 13.5, color: color.ink },
  upVenue: { fontSize: 12, color: color.ink3, marginTop: 2 },
  upDate: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 12.5, color: color.court },
});
