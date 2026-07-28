/**
 * Competition detail renderers — stage 8.8 B1. `BracketView`/`TableView`/
 * `RoundListView`/`TieSheetView`: the four view primitives v2 §2.4
 * documented but Stage 5 never built (only `LadderView`, `ladder.tsx`,
 * ever shipped — confirmed by grep, not a "don't rewrite" situation).
 * Visual structure follows `docs/prototypes/rally-competition-page.jsx`
 * (a JSX/Tailwind mockup, not part of the codebase) as a blueprint,
 * translated into real RN using `@/theme/tokens`, i18n, logical style
 * props, and `IBMPlexMono` for every numeral via `fmtNum`.
 *
 * The bracket's round-to-round flow is kept visually LTR under RTL via
 * `LtrRow`-style forcing, the same treatment CLAUDE.md already mandates
 * for scoreboards/clock times/set scores — a bracket draw is the same
 * category of structured, direction-independent content, and forcing one
 * direction is what guarantees the connector shapes never mirror
 * incorrectly (there's only one code path, not two to keep in sync).
 * Player/team names inside each cell still render in the ambient script
 * normally — only the diagram's flow direction is pinned.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Avatar, Card, initialsFromName, toneFromSeed, useFonts2 } from '@/components/ui';
import { color, radius, space } from '@/theme/tokens';
import { fmtNum, useIsRTL } from '@/i18n';

/* ------------------------------------------------------------------ */
/* TableView — standings for pool/league/box/swiss-standings stages     */
/* ------------------------------------------------------------------ */
export interface TableRow {
  entryId: string;
  rank: number;
  name: string;
  wins: number;
  losses: number;
  points: number;
  isYou?: boolean;
  qualifies?: boolean;
  relegates?: boolean;
}

export function TableView({
  title,
  rows,
  note,
}: {
  title?: string;
  rows: TableRow[];
  note?: string;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const rtl = useIsRTL();
  const ptsAlign = { textAlign: rtl ? ('left' as const) : ('right' as const) };
  return (
    <Card>
      {title ? (
        <View style={tv.titleBar}>
          <Text numberOfLines={1} style={[tv.titleText, { fontFamily: f.bodyBold }]}>{title}</Text>
        </View>
      ) : null}
      <View style={tv.head}>
        <Text style={[tv.headText, tv.colRank, { fontFamily: f.bodyMed }]}>#</Text>
        <Text style={[tv.headText, { flex: 1, fontFamily: f.bodyMed }]}>{t('col_player')}</Text>
        <Text style={[tv.headText, tv.colRecord, { fontFamily: f.bodyMed }]}>{t('col_record')}</Text>
        <Text style={[tv.headText, tv.colPts, ptsAlign, { fontFamily: f.bodyMed }]}>{t('col_pts')}</Text>
      </View>
      {rows.map((row, i) => (
        <View
          key={row.entryId}
          style={[
            tv.row,
            i > 0 && tv.rowDivider,
            row.qualifies && tv.rowQualify,
            row.relegates && tv.rowRelegate,
          ]}
        >
          <Text style={[tv.rankNum, tv.colRank]}>{fmtNum(row.rank)}</Text>
          <View style={tv.playerCell}>
            <Avatar initials={initialsFromName(row.name)} tone={toneFromSeed(row.entryId)} size={26} />
            <Text numberOfLines={1} style={[tv.playerName, { fontFamily: f.bodyBold }]}>
              {row.name}{row.isYou ? ` · ${t('you_tag')}` : ''}
            </Text>
          </View>
          <Text style={[tv.record, tv.colRecord]}>{fmtNum(row.wins)}–{fmtNum(row.losses)}</Text>
          <Text style={[tv.points, tv.colPts, ptsAlign]}>{fmtNum(row.points)}</Text>
        </View>
      ))}
      {note ? (
        <View style={tv.noteBar}>
          <Text style={[tv.noteText, { fontFamily: f.body }]}>{note}</Text>
        </View>
      ) : null}
    </Card>
  );
}

const tv = StyleSheet.create({
  titleBar: { paddingHorizontal: space.md, paddingVertical: space.sm, backgroundColor: color.paper },
  titleText: { fontSize: 11, color: color.ink2, textTransform: 'uppercase', letterSpacing: 0.6 },
  head: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: color.line,
  },
  headText: { fontSize: 10, color: color.ink3, textTransform: 'uppercase', letterSpacing: 0.5 },
  colRank: { width: 24 },
  colRecord: { width: 56, textAlign: 'center' },
  colPts: { width: 44 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, paddingVertical: 9 },
  rowDivider: { borderTopWidth: 1, borderTopColor: color.line },
  rowQualify: { backgroundColor: color.winSoft },
  rowRelegate: { backgroundColor: color.lossSoft },
  rankNum: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 13, color: color.ink },
  playerCell: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  playerName: { flex: 1, fontSize: 12.5, color: color.ink },
  record: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 11, color: color.ink2, width: 56, textAlign: 'center' },
  points: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 13, color: color.ink, width: 44 },
  noteBar: { paddingHorizontal: space.md, paddingVertical: 8, backgroundColor: color.paper },
  noteText: { fontSize: 10.5, color: color.ink3, lineHeight: 15 },
});

/* ------------------------------------------------------------------ */
/* RoundListView — swiss pairings / league matchdays                    */
/* ------------------------------------------------------------------ */
export interface RoundListPair {
  id: string;
  aName: string;
  bName: string;
  statusText: string; // score, "live", or a date — resolved by the caller
  live?: boolean;
}

export function RoundListView({
  label,
  pairs,
}: {
  label: string;
  pairs: RoundListPair[];
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <Card>
      <View style={rl.head}>
        <Text numberOfLines={1} style={[rl.headText, { fontFamily: f.bodyBold }]}>{label}</Text>
      </View>
      {pairs.map((p, i) => (
        <View key={p.id} style={[rl.row, i > 0 && rl.rowDivider]}>
          <Text numberOfLines={1} style={[rl.pairText, { fontFamily: f.body, flex: 1 }]}>
            {p.aName} <Text style={{ color: color.ink3 }}>{t('vs')}</Text> {p.bName}
          </Text>
          <Text style={[rl.statusText, p.live && rl.statusLive]}>{p.statusText}</Text>
        </View>
      ))}
    </Card>
  );
}

const rl = StyleSheet.create({
  head: { paddingHorizontal: space.md, paddingVertical: space.sm, backgroundColor: color.paper },
  headText: { fontSize: 11, color: color.ink2, textTransform: 'uppercase', letterSpacing: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: 10 },
  rowDivider: { borderTopWidth: 1, borderTopColor: color.line },
  pairText: { fontSize: 12.5, color: color.ink },
  statusText: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 11, color: color.ink2, writingDirection: 'ltr' },
  statusLive: { color: color.loss },
});

/* ------------------------------------------------------------------ */
/* BracketView — a single elimination draw, any round count             */
/* ------------------------------------------------------------------ */
export interface BracketMatchCell {
  id: string;
  entryAName: string | null;
  entryBName: string | null;
  scoreA?: string;
  scoreB?: string;
  winner: 'A' | 'B' | null;
  isYouA?: boolean;
  isYouB?: boolean;
  highlight?: boolean;
}

function MatchBox({ match }: { match: BracketMatchCell }) {
  const f = useFonts2();
  const aName = match.entryAName ?? '—';
  const bName = match.entryBName ?? '—';
  const aWon = match.winner === 'A';
  const bWon = match.winner === 'B';
  return (
    <View style={[bv.matchBox, match.highlight && bv.matchBoxHighlight]}>
      <View style={[bv.matchSlot, aWon && bv.matchSlotWon]}>
        <Text numberOfLines={1} style={[bv.slotName, { fontFamily: f.bodyMed }, aName === '—' && bv.slotNameEmpty, match.isYouA && bv.slotNameYou]}>
          {aName}
        </Text>
        {match.scoreA ? <Text style={[bv.slotScore, aWon && bv.slotScoreWon]}>{match.scoreA}</Text> : null}
      </View>
      <View style={[bv.matchSlot, bv.matchSlotBottom, bWon && bv.matchSlotWon]}>
        <Text numberOfLines={1} style={[bv.slotName, { fontFamily: f.bodyMed }, bName === '—' && bv.slotNameEmpty, match.isYouB && bv.slotNameYou]}>
          {bName}
        </Text>
        {match.scoreB ? <Text style={[bv.slotScore, bWon && bv.slotScoreWon]}>{match.scoreB}</Text> : null}
      </View>
    </View>
  );
}

function Connector({ height }: { height: number }) {
  return <View style={[bv.connector, { height }]} />;
}

/** One elimination draw: `rounds[r]` is round `r+1`'s matches, in draw
 *  order. Column spacing/connector heights double per round — the same
 *  "good enough" bracket layout the reference prototype uses, not a
 *  pixel-exact graph-layout algorithm. */
export function BracketView({
  rounds,
  roundLabels,
  footnote,
}: {
  rounds: BracketMatchCell[][];
  roundLabels: string[];
  footnote?: string;
}) {
  const baseGap = 12;
  const baseMatchHeight = 52;
  return (
    <View style={bv.wrap}>
      <View style={bv.scroller}>
        {rounds.map((matches, r) => {
          const gap = baseGap * 2 ** r;
          return (
            <React.Fragment key={r}>
              {r > 0 ? (
                <View style={bv.connectorCol}>
                  {matches.map((m) => (
                    <Connector key={m.id} height={baseMatchHeight + gap / 2} />
                  ))}
                </View>
              ) : null}
              <View style={[bv.col, { gap }]}>
                <Text numberOfLines={1} style={bv.colLabel}>{roundLabels[r]}</Text>
                {matches.map((m) => <MatchBox key={m.id} match={m} />)}
              </View>
            </React.Fragment>
          );
        })}
      </View>
      {footnote ? <Text style={bv.footnote}>{footnote}</Text> : null}
    </View>
  );
}

const bv = StyleSheet.create({
  wrap: { paddingVertical: space.sm },
  scroller: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  col: { alignItems: 'stretch', justifyContent: 'center' },
  colLabel: {
    fontSize: 9, color: color.ink3, textTransform: 'uppercase', letterSpacing: 0.8,
    textAlign: 'center', marginBottom: 6, writingDirection: 'ltr',
  },
  connectorCol: { justifyContent: 'space-around', alignSelf: 'stretch' },
  connector: {
    width: 14, borderTopWidth: 2, borderBottomWidth: 2, borderRightWidth: 2,
    borderColor: color.line, borderTopEndRadius: 8, borderBottomEndRadius: 8,
  },
  matchBox: {
    width: 122, borderRadius: radius.tag * 2, borderWidth: 1, borderColor: color.line,
    backgroundColor: color.card, overflow: 'hidden',
  },
  matchBoxHighlight: { borderColor: color.court },
  matchSlot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingVertical: 6 },
  matchSlotBottom: { borderTopWidth: 1, borderTopColor: color.line },
  matchSlotWon: { backgroundColor: color.winSoft },
  slotName: { fontSize: 11, color: color.ink, flexShrink: 1 },
  slotNameEmpty: { color: color.ink3 },
  slotNameYou: { color: color.court },
  slotScore: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 11, color: color.ink3, writingDirection: 'ltr' },
  slotScoreWon: { color: color.win },
  footnote: { fontSize: 10.5, color: color.ink3, textAlign: 'center', marginTop: space.sm },
});

/* ------------------------------------------------------------------ */
/* TieSheetView — team fixture with nested rubbers                      */
/* ------------------------------------------------------------------ */
export interface TieRubber {
  id: string;
  label: string;
  aName: string;
  bName: string;
  score?: string;
  winner: 'A' | 'B' | null;
  live?: boolean;
}

export function TieSheetView({
  teamAName,
  teamBName,
  scoreA,
  scoreB,
  decided,
  rubbers,
}: {
  teamAName: string;
  teamBName: string;
  scoreA: number;
  scoreB: number;
  decided: boolean;
  rubbers: TieRubber[];
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  return (
    <View>
      <View style={ts.hero}>
        <View style={ts.heroTeam}>
          <Avatar initials={initialsFromName(teamAName)} tone={toneFromSeed(teamAName)} size={40} />
          <Text numberOfLines={1} style={[ts.heroTeamName, { fontFamily: f.bodyBold }]}>{teamAName}</Text>
        </View>
        <Text style={ts.heroScore}>{fmtNum(scoreA)} – {fmtNum(scoreB)}</Text>
        <View style={ts.heroTeam}>
          <Avatar initials={initialsFromName(teamBName)} tone={toneFromSeed(teamBName)} size={40} />
          <Text numberOfLines={1} style={[ts.heroTeamName, { fontFamily: f.bodyBold }]}>{teamBName}</Text>
        </View>
      </View>
      {decided ? (
        <Text style={[ts.heroStatus, { fontFamily: f.bodyBold }]}>{t('tie_decided')}</Text>
      ) : null}
      {rubbers.map((r) => (
        <View key={r.id} style={[ts.rubberCard, r.live && ts.rubberCardLive]}>
          <View style={ts.rubberHead}>
            <Text style={[ts.rubberLabel, { fontFamily: f.bodyBold }]}>{r.label}</Text>
            {r.live ? (
              <View style={ts.liveRow}>
                <View style={ts.liveDot} />
                <Text style={[ts.liveText, { fontFamily: f.bodyBold }]}>{t('live_now')}</Text>
              </View>
            ) : null}
          </View>
          <View style={[ts.rubberSide, r.winner === 'A' && ts.rubberSideWon]}>
            <Text numberOfLines={1} style={[ts.rubberName, { fontFamily: f.body }]}>{r.aName}</Text>
            {r.score ? <Text style={ts.rubberScore}>{r.score}</Text> : null}
          </View>
          <View style={[ts.rubberSide, ts.rubberSideBottom, r.winner === 'B' && ts.rubberSideWon]}>
            <Text numberOfLines={1} style={[ts.rubberName, { fontFamily: f.body }]}>{r.bName}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const ts = StyleSheet.create({
  hero: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: color.court, borderRadius: radius.card, padding: space.lg, marginBottom: 4,
  },
  heroTeam: { alignItems: 'center', gap: 6, flex: 1 },
  heroTeamName: { fontSize: 12, color: color.white, textAlign: 'center' },
  heroScore: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 26, color: color.white, writingDirection: 'ltr' },
  heroStatus: { fontSize: 10, color: color.ball, textAlign: 'center', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: space.sm },
  rubberCard: {
    borderRadius: radius.card, borderWidth: 1, borderColor: color.line, backgroundColor: color.card,
    overflow: 'hidden', marginBottom: 8,
  },
  rubberCardLive: { borderColor: color.court },
  rubberHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: space.md, paddingVertical: 6, backgroundColor: color.paper,
  },
  rubberLabel: { fontSize: 9, color: color.ink3, textTransform: 'uppercase', letterSpacing: 0.8 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: color.loss },
  liveText: { fontSize: 9, color: color.loss, textTransform: 'uppercase', letterSpacing: 0.6 },
  rubberSide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.md, paddingVertical: 8 },
  rubberSideBottom: { borderTopWidth: 1, borderTopColor: color.line },
  rubberSideWon: { backgroundColor: color.winSoft },
  rubberName: { fontSize: 12, color: color.ink, flexShrink: 1 },
  rubberScore: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 11.5, color: color.ink2, writingDirection: 'ltr' },
});
