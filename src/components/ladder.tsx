/**
 * Rally ladder — Stage 3. Ladder hero, segmented control (Rankings live,
 * Matches/Stats/Calendar are stubs), rank table, and upcoming matches.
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

/* ------------------------------------------------------------------ */
/* Mock data — ladder/player/venue names are UGC → never localized.    */
/* ------------------------------------------------------------------ */
const PLAYER_COUNT = 128;

type Movement = { dir: 'up' | 'down' | 'flat'; n: number };

interface RankRow {
  rank: number;
  movement: Movement;
  initials: string;
  tone: string;
  name: string;
  wins: number;
  losses: number;
  form: Array<'W' | 'L'>;
  points: number;
  isYou?: boolean;
}

const RANK_TREND = [11, 10, 9, 7, 5, 4]; // your rank over the last 6 weeks — lower is better

const ROWS: RankRow[] = [
  { rank: 1, movement: { dir: 'flat', n: 0 }, initials: 'TS', tone: 'a4', name: 'Tomasz Sikora', wins: 18, losses: 2, form: ['W', 'W', 'W', 'W', 'W'], points: 2340 },
  { rank: 2, movement: { dir: 'up', n: 1 }, initials: 'LK', tone: 'a2', name: 'Lena Kovač', wins: 16, losses: 4, form: ['W', 'W', 'L', 'W', 'W'], points: 2205 },
  { rank: 3, movement: { dir: 'down', n: 1 }, initials: 'AR', tone: 'a5', name: 'Aisha Rahman', wins: 15, losses: 5, form: ['L', 'W', 'W', 'W', 'L'], points: 2140 },
  { rank: 4, movement: { dir: 'up', n: 3 }, initials: 'YO', tone: 'a1', name: 'Yasmin Okafor', wins: 14, losses: 6, form: ['W', 'W', 'W', 'L', 'W'], points: 2080, isYou: true },
  { rank: 5, movement: { dir: 'down', n: 1 }, initials: 'MR', tone: 'a3', name: 'Marco Ruiz', wins: 13, losses: 7, form: ['L', 'L', 'W', 'W', 'W'], points: 1990 },
  { rank: 6, movement: { dir: 'up', n: 2 }, initials: 'SO', tone: 'a1', name: 'Sam Ortiz', wins: 12, losses: 8, form: ['W', 'L', 'W', 'L', 'W'], points: 1915 },
  { rank: 7, movement: { dir: 'flat', n: 0 }, initials: 'EA', tone: 'a6', name: 'Elif Aydın', wins: 11, losses: 9, form: ['W', 'W', 'L', 'L', 'W'], points: 1860 },
  { rank: 8, movement: { dir: 'down', n: 2 }, initials: 'NP', tone: 'a6', name: 'Nadia Petrova', wins: 10, losses: 10, form: ['L', 'W', 'L', 'W', 'L'], points: 1790 },
  { rank: 9, movement: { dir: 'up', n: 1 }, initials: 'JB', tone: 'a2', name: 'Jon Beck', wins: 9, losses: 11, form: ['L', 'L', 'W', 'L', 'W'], points: 1705 },
  { rank: 10, movement: { dir: 'down', n: 1 }, initials: 'CP', tone: 'a3', name: 'Chidi Pham', wins: 8, losses: 12, form: ['L', 'W', 'L', 'L', 'L'], points: 1630 },
];

interface UpcomingMatch {
  id: string;
  opponent: string;
  opponentInitials: string;
  opponentTone: string;
  venue: string;
  date: Date;
}

const UPCOMING: UpcomingMatch[] = [
  { id: 'u1', opponent: 'Marco Ruiz', opponentInitials: 'MR', opponentTone: 'a3', venue: 'Riverside Racket Club', date: new Date(2026, 6, 22, 18, 0) },
  { id: 'u2', opponent: 'Sam Ortiz', opponentInitials: 'SO', opponentTone: 'a1', venue: 'Club Pinehurst', date: new Date(2026, 6, 26, 9, 30) },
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
  const you = ROWS.find((r) => r.isYou)!;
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

function RankRowItem({ row }: { row: RankRow }) {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <View style={[st.row, row.isYou && st.rowYou]}>
      <View style={st.colRank}>
        <Text style={[st.rankNum, { color: row.isYou ? color.court : color.ink }]}>{fmtNum(row.rank)}</Text>
        <MovementIcon movement={row.movement} />
      </View>
      <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <Avatar initials={row.initials} tone={row.tone} size={34} ring={row.isYou ? 'court' : undefined} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text numberOfLines={1} style={[st.rowName, { fontFamily: f.bodyBold }]}>{row.name}</Text>
            {row.isYou ? (
              <View style={st.youTag}>
                <Text style={[st.youTagText, { fontFamily: f.bodyBold }]}>{t('you_tag')}</Text>
              </View>
            ) : null}
          </View>
          <LtrRow>
            <Text style={st.wl}>{fmtNum(row.wins)}–{fmtNum(row.losses)}</Text>
          </LtrRow>
        </View>
      </View>
      <View style={[st.colForm, { flexDirection: 'row', gap: 3 }]}>
        {row.form.map((r, i) => (
          <View key={i} style={[st.formDot, { backgroundColor: r === 'W' ? color.win : color.loss }]} />
        ))}
      </View>
      <Text style={[st.pts, st.colPts]}>{fmtNum(row.points)}</Text>
    </View>
  );
}

function Rankings() {
  return (
    <Card>
      <View style={{ padding: space.md }}>
        <RankingsHeader />
        {ROWS.map((row) => (
          <RankRowItem key={row.rank} row={row} />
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
  if (UPCOMING.length === 0) return null;
  return (
    <>
      <Text style={[st.sectionTitle, { fontFamily: f.bodyBold }]}>{t('upcoming_matches')}</Text>
      <Card>
        <View style={{ padding: space.md, gap: space.md }}>
          {UPCOMING.map((m, i) => (
            <View key={m.id} style={[st.upRow, i > 0 && st.upRowDivider]}>
              <Avatar initials={m.opponentInitials} tone={m.opponentTone} size={38} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={[st.upName, { fontFamily: f.bodyBold }]}>
                  {t('vs')} {m.opponent}
                </Text>
                <Text numberOfLines={1} style={[st.upVenue, { fontFamily: f.body }]}>{m.venue}</Text>
              </View>
              <LtrRow style={{ alignItems: 'center' }}>
                <Text style={st.upDate}>
                  {fmtDate(m.date, { day: '2-digit', month: 'short' })}
                </Text>
              </LtrRow>
            </View>
          ))}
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

export function LadderScreen() {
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
