/**
 * Competition detail — stage 8.8 B1. ONE route for every format family,
 * closing the gap `src/components/competition.tsx`'s own header comment
 * documented ("bracket/pool renderers are still unbuilt") and absorbing
 * what the Ladder-only inline expand used to do on the Playing list.
 *
 * Dispatch is entirely by `Stage.type` (+ the `bracketSection`/
 * `boxLeague`/`compassDirection`/`cycleNumber` bookkeeping stage 8.8's
 * backend work tags onto `Stage.config`) — never by `formatType`/variant
 * string comparisons here (mirrors the backend's own composition rule).
 * Entries referenced by a Fixture can live on a DIFFERENT stage of the
 * same competition (the bracket family shares one Entry set across its
 * winners/losers/final or compass-chain stages — see
 * `api/src/competitions/seeding.service.ts`'s stage 8.8 doc comments), so
 * every lookup here is competition-wide (`allEntries`), never
 * `stage.entries` alone.
 *
 * B1 scope: header + the primary renderer(s) per format. Participants/
 * Fixtures tabs and the organizer management strip are stage 8.8 B2.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen, Skeleton, StepHeader, useFonts2 } from '@/components/ui';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { LadderView } from '@/components/ladder';
import {
  BracketMatchCell,
  BracketView,
  RoundListPair,
  RoundListView,
  TableRow,
  TableView,
  TieRubber,
  TieSheetView,
} from '@/components/competition-views';
import { color, radius, space } from '@/theme/tokens';
import { fmtDate, fmtNum } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import { useCompetitionsStore } from '@/store/competitions';
import { useCommunityQuery } from '@/queries/community';
import { useToastStore } from '@/store/toast';
import { Competition, Entry, Fixture, Stage } from '@/api/types';

type Trans = (key: string, opts?: Record<string, unknown>) => string;

/* ------------------------------------------------------------------ */
/* Data adaptation — real Entry/Fixture/StandingEntry -> renderer props */
/* ------------------------------------------------------------------ */
function allEntries(competition: Competition): Entry[] {
  return competition.stages.flatMap((s) => s.entries);
}

function nameFor(entries: Entry[], id: string | null): string | null {
  if (!id) return null;
  return entries.find((e) => e.id === id)?.name ?? null;
}

function orderedFixturesInRound(stage: Stage, round: number): Fixture[] {
  return stage.fixtures
    .filter((f) => f.round === round)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

function roundNumbersOf(stage: Stage): number[] {
  return [...new Set(stage.fixtures.map((f) => f.round).filter((r): r is number => r != null))].sort(
    (a, b) => a - b,
  );
}

function toBracketCell(f: Fixture, entries: Entry[], youEntryId?: string): BracketMatchCell {
  const winnerId = f.result?.winnerEntryId ?? (f.status === 'walkover' ? (f.entryAId ?? f.entryBId) : null);
  const winner: 'A' | 'B' | null = winnerId ? (winnerId === f.entryAId ? 'A' : 'B') : null;
  const sets = f.result?.scoreJson?.sets;
  const setsWon = (side: 'a' | 'b') => {
    if (f.status === 'walkover' || !sets) return undefined;
    const other = side === 'a' ? 'b' : 'a';
    return fmtNum(sets.filter((s) => s[side] > s[other]).length);
  };
  return {
    id: f.id,
    entryAName: nameFor(entries, f.entryAId),
    entryBName: nameFor(entries, f.entryBId),
    scoreA: setsWon('a'),
    scoreB: setsWon('b'),
    winner,
    isYouA: !!youEntryId && f.entryAId === youEntryId,
    isYouB: !!youEntryId && f.entryBId === youEntryId,
  };
}

/** Final/Semifinal/Quarterfinal only makes cultural sense for a stage
 *  that genuinely ends in a single "the final" — the winners bracket, a
 *  plain single-elim draw, a compass direction, main/consolation draws.
 *  The losers/backdraw bracket's last round is its own final, but earlier
 *  rounds are just "Round N", not borrowed tennis terminology. */
function bracketRoundLabel(t: Trans, index: number, total: number, plainRounds?: boolean): string {
  const fromEnd = total - 1 - index;
  if (fromEnd === 0) return t('bracket_final');
  if (plainRounds) return t('bracket_round_n', { n: fmtNum(index + 1) });
  if (fromEnd === 1 && total > 1) return t('bracket_semifinals');
  if (fromEnd === 2 && total > 2) return t('bracket_quarterfinals');
  return t('bracket_round_n', { n: fmtNum(index + 1) });
}

function bracketPropsFromStage(stage: Stage, entries: Entry[], t: Trans, youEntryId?: string) {
  const section = (stage.config as Record<string, unknown>).bracketSection as string | undefined;
  const plainRounds = section === 'losers' || section === 'backdraw';
  const roundNumbers = roundNumbersOf(stage);
  const rounds = roundNumbers.map((rn) => orderedFixturesInRound(stage, rn).map((f) => toBracketCell(f, entries, youEntryId)));
  const roundLabels = roundNumbers.map((_rn, i) => bracketRoundLabel(t, i, roundNumbers.length, plainRounds));
  return { rounds, roundLabels };
}

function tableRowsFromStandings(standingEntries: Stage['standingEntries'], entries: Entry[], youEntryId?: string): TableRow[] {
  return [...standingEntries]
    .sort((a, b) => a.rank - b.rank)
    .map((se) => ({
      entryId: se.entryId,
      rank: se.rank,
      name: entries.find((e) => e.id === se.entryId)?.name ?? '—',
      wins: se.record.wins ?? 0,
      losses: se.record.losses ?? 0,
      points: se.points,
      isYou: se.entryId === youEntryId,
    }));
}

/** Group+Knockout has no explicit group id on Entry/StandingEntry — two
 *  entries share a group iff they share a fixture. Same adjacency-BFS
 *  technique `ProgressionService.advancePoolToKnockout` already uses
 *  server-side, mirrored here for display grouping. */
function inferGroups(stage: Stage): string[][] {
  const adjacency = new Map<string, Set<string>>();
  for (const f of stage.fixtures) {
    if (!f.entryAId || !f.entryBId) continue;
    if (!adjacency.has(f.entryAId)) adjacency.set(f.entryAId, new Set());
    if (!adjacency.has(f.entryBId)) adjacency.set(f.entryBId, new Set());
    adjacency.get(f.entryAId)!.add(f.entryBId);
    adjacency.get(f.entryBId)!.add(f.entryAId);
  }
  const visited = new Set<string>();
  const groups: string[][] = [];
  for (const se of stage.standingEntries) {
    if (visited.has(se.entryId)) continue;
    const group: string[] = [];
    const queue = [se.entryId];
    while (queue.length) {
      const id = queue.shift()!;
      if (visited.has(id)) continue;
      visited.add(id);
      group.push(id);
      for (const n of adjacency.get(id) ?? []) if (!visited.has(n)) queue.push(n);
    }
    groups.push(group);
  }
  return groups;
}

function roundListPropsFromStage(stage: Stage, entries: Entry[], t: Trans) {
  return roundNumbersOf(stage).map((rn) => ({
    round: rn,
    label: t('swiss_round_label', { n: fmtNum(rn) }),
    pairs: orderedFixturesInRound(stage, rn).map((f): RoundListPair => {
      const aName = nameFor(entries, f.entryAId) ?? '—';
      const bName = nameFor(entries, f.entryBId) ?? '—';
      const sets = f.result?.scoreJson?.sets;
      const statusText = sets
        ? sets.map((s) => `${fmtNum(s.a)}-${fmtNum(s.b)}`).join(' ')
        : f.scheduledAt
          ? fmtDate(new Date(f.scheduledAt), { day: '2-digit', month: 'short' })
          : '—';
      return { id: f.id, aName, bName, statusText };
    }),
  }));
}

interface TieSheetData {
  id: string;
  teamAName: string;
  teamBName: string;
  scoreA: number;
  scoreB: number;
  decided: boolean;
  rubbers: TieRubber[];
}

function tiesFromStage(stage: Stage, entries: Entry[], t: Trans): TieSheetData[] {
  const rubbersOf = (tieId: string) =>
    stage.fixtures.filter((f) => f.parentFixtureId === tieId).sort((a, b) => (a.round ?? 0) - (b.round ?? 0));
  const ties = stage.fixtures.filter((f) => !f.parentFixtureId && rubbersOf(f.id).length > 0);
  return ties.map((tie) => {
    const rubbers = rubbersOf(tie.id);
    let scoreA = 0;
    let scoreB = 0;
    const tieRubbers: TieRubber[] = rubbers.map((r, i) => {
      const winnerId = r.result?.winnerEntryId ?? (r.status === 'walkover' ? (r.entryAId ?? r.entryBId) : null);
      const winner: 'A' | 'B' | null = winnerId ? (winnerId === r.entryAId ? 'A' : 'B') : null;
      if (winner === 'A') scoreA += 1;
      if (winner === 'B') scoreB += 1;
      const sets = r.result?.scoreJson?.sets;
      return {
        id: r.id,
        label: t('rubber_label', { n: fmtNum(i + 1) }),
        aName: nameFor(entries, r.entryAId) ?? '—',
        bName: nameFor(entries, r.entryBId) ?? '—',
        score: sets ? sets.map((s) => `${fmtNum(s.a)}-${fmtNum(s.b)}`).join(' ') : undefined,
        winner,
        live: !r.result && r.status !== 'pending' && r.status !== 'walkover',
      };
    });
    return {
      id: tie.id,
      teamAName: nameFor(entries, tie.entryAId) ?? '—',
      teamBName: nameFor(entries, tie.entryBId) ?? '—',
      scoreA,
      scoreB,
      decided: rubbers.length > 0 && rubbers.every((r) => !!r.result || r.status === 'walkover'),
      rubbers: tieRubbers,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Per-stage renderer dispatch — dispatches on Stage.type + config       */
/* bookkeeping only, never formatType/variant strings.                   */
/* ------------------------------------------------------------------ */
function StageBody({
  competitionId,
  stage,
  entries,
  youEntryId,
  sectionLabel,
}: {
  competitionId: string;
  stage: Stage;
  entries: Entry[];
  youEntryId?: string;
  sectionLabel?: string;
}) {
  const { t } = useTranslation();
  const config = stage.config as Record<string, unknown>;

  if (stage.type === 'ladder') {
    return <LadderView competitionId={competitionId} stageId={stage.id} />;
  }

  if (stage.type === 'bracket') {
    const { rounds, roundLabels } = bracketPropsFromStage(stage, entries, t, youEntryId);
    if (rounds.length === 0) return <Text style={dv.emptyText}>{t('no_fixtures_yet')}</Text>;
    return (
      <View>
        {sectionLabel ? <Text style={dv.sectionTitle}>{sectionLabel}</Text> : null}
        <BracketView rounds={rounds} roundLabels={roundLabels} />
      </View>
    );
  }

  if (stage.type === 'swiss' || config.variant === 'swiss') {
    const rounds = roundListPropsFromStage(stage, entries, t);
    return (
      <View>
        {rounds.map((r) => (
          <View key={r.round} style={{ marginBottom: space.sm }}>
            <RoundListView label={r.label} pairs={r.pairs} />
          </View>
        ))}
        <TableView rows={tableRowsFromStandings(stage.standingEntries, entries, youEntryId)} />
      </View>
    );
  }

  // pool: round robin, group+knockout, league, box, or a team pool structure.
  const isGroupKnockout = config.variant === 'groupKnockout';
  const numberOfGroups = typeof config.numberOfGroups === 'number' ? config.numberOfGroups : undefined;
  const advancingPerGroup = typeof config.advancingPerGroup === 'number' ? config.advancingPerGroup : 0;

  if (isGroupKnockout && (numberOfGroups ?? 0) > 1) {
    const groups = inferGroups(stage);
    return (
      <View>
        {groups.map((groupIds, i) => {
          const rows = tableRowsFromStandings(
            stage.standingEntries.filter((se) => groupIds.includes(se.entryId)),
            entries,
            youEntryId,
          ).map((row, idx) => ({ ...row, qualifies: idx < advancingPerGroup }));
          return (
            <View key={i} style={{ marginBottom: space.sm }}>
              <TableView title={`${t('col_player')} ${String.fromCharCode(65 + i)}`} rows={rows} />
            </View>
          );
        })}
      </View>
    );
  }

  const rows = tableRowsFromStandings(stage.standingEntries, entries, youEntryId);
  return <TableView rows={rows} />;
}

/* ------------------------------------------------------------------ */
/* Bracket-family section dispatch (single/double/compass/consolation/  */
/* feedIn) — reads Stage.config.bracketSection, never variant strings.  */
/* ------------------------------------------------------------------ */
function BracketFamilyBody({ competition, youEntryId }: { competition: Competition; youEntryId?: string }) {
  const { t } = useTranslation();
  const entries = useMemo(() => allEntries(competition), [competition]);
  const [direction, setDirection] = useState(0);

  const bracketStages = competition.stages.filter((s) => s.type === 'bracket');
  const sections = bracketStages.map((s) => (s.config as Record<string, unknown>).bracketSection as string | undefined);

  if (sections.every((s) => !s)) {
    // Plain Single Elimination / Mini Tournament — one stage, no section tag.
    const stage = bracketStages[0];
    if (!stage) return null;
    return <StageBody competitionId={competition.id} stage={stage} entries={entries} youEntryId={youEntryId} />;
  }

  if (sections.includes('winners')) {
    // Double Elimination: winners / losers / final.
    const winners = bracketStages.find((s) => (s.config as Record<string, unknown>).bracketSection === 'winners')!;
    const losers = bracketStages.find((s) => (s.config as Record<string, unknown>).bracketSection === 'losers');
    const final = bracketStages.find((s) => (s.config as Record<string, unknown>).bracketSection === 'final');
    return (
      <View>
        <StageBody competitionId={competition.id} stage={winners} entries={entries} youEntryId={youEntryId} sectionLabel={t('bracket_winners')} />
        {losers ? (
          <StageBody competitionId={competition.id} stage={losers} entries={entries} youEntryId={youEntryId} sectionLabel={t('bracket_losers')} />
        ) : null}
        {final ? (
          <StageBody
            competitionId={competition.id}
            stage={final}
            entries={entries}
            youEntryId={youEntryId}
            sectionLabel={final.fixtures.some((f) => f.round === 2) ? t('bracket_reset_match') : t('bracket_grand_final')}
          />
        ) : null}
      </View>
    );
  }

  if (sections.includes('compass')) {
    const directionStages = bracketStages.filter((s) => (s.config as Record<string, unknown>).bracketSection === 'compass');
    const active = directionStages[direction] ?? directionStages[0];
    return (
      <View>
        <View style={dv.tabRow}>
          {directionStages.map((s, i) => {
            const dirKey = (s.config as Record<string, unknown>).compassDirection as string;
            return (
              <Text
                key={s.id}
                onPress={() => setDirection(i)}
                style={[dv.tab, i === direction && dv.tabActive]}
              >
                {t(`charter_val_compass_${dirKey}`)}
              </Text>
            );
          })}
        </View>
        {active ? <StageBody competitionId={competition.id} stage={active} entries={entries} youEntryId={youEntryId} /> : null}
      </View>
    );
  }

  // Consolation / Feed-in: main + backdraw.
  const main = bracketStages.find((s) => (s.config as Record<string, unknown>).bracketSection === 'main');
  const backdraw = bracketStages.find((s) => (s.config as Record<string, unknown>).bracketSection === 'backdraw');
  if (!main) return null;
  return (
    <View>
      <StageBody competitionId={competition.id} stage={main} entries={entries} youEntryId={youEntryId} sectionLabel={t('bracket_main')} />
      {backdraw ? (
        <StageBody competitionId={competition.id} stage={backdraw} entries={entries} youEntryId={youEntryId} sectionLabel={t('bracket_backdraw')} />
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Box League body — per-box tables + a cycle selector over archived    */
/* cycles, all already present in competition.stages (nothing deleted). */
/* ------------------------------------------------------------------ */
function BoxLeagueBody({ competition, youEntryId }: { competition: Competition; youEntryId?: string }) {
  const { t } = useTranslation();
  const entries = useMemo(() => allEntries(competition), [competition]);
  const boxStages = competition.stages.filter((s) => (s.config as Record<string, unknown>).boxLeague === true);
  const cycles = [...new Set(boxStages.map((s) => (s.config as Record<string, unknown>).cycleNumber as number))].sort((a, b) => b - a);
  const [cycle, setCycle] = useState(cycles[0]);
  const activeCycle = cycles.includes(cycle) ? cycle : cycles[0];
  const isArchived = activeCycle !== cycles[0];

  const boxesInCycle = boxStages
    .filter((s) => (s.config as Record<string, unknown>).cycleNumber === activeCycle)
    .sort((a, b) => ((a.config as Record<string, unknown>).boxIndex as number) - ((b.config as Record<string, unknown>).boxIndex as number));

  return (
    <View>
      <View style={dv.tabRow}>
        {cycles.map((c) => (
          <Text key={c} onPress={() => setCycle(c)} style={[dv.tab, c === activeCycle && dv.tabActive]}>
            {t('box_cycle_label', { n: fmtNum(c) })}
          </Text>
        ))}
      </View>
      {isArchived ? <Text style={dv.archivedBadge}>{t('box_cycle_archived_badge')}</Text> : null}
      {boxesInCycle.map((box, i) => {
        const config = box.config as Record<string, unknown>;
        const rows = tableRowsFromStandings(box.standingEntries, entries, youEntryId).map((row, idx) => ({
          ...row,
          qualifies: i > 0 && idx < ((config.promoteCount as number) ?? 0),
          relegates: i < boxesInCycle.length - 1 && idx >= standingCountFor(box) - ((config.relegateCount as number) ?? 0),
        }));
        return (
          <View key={box.id} style={{ marginBottom: space.sm }}>
            <TableView title={t('box_label', { n: fmtNum(i + 1) })} rows={rows} />
          </View>
        );
      })}
    </View>
  );
}
function standingCountFor(box: Stage) {
  return box.standingEntries.length;
}

/* ------------------------------------------------------------------ */
/* Team body — one TieSheetView per tie in the stage.                   */
/* ------------------------------------------------------------------ */
function TeamBody({ competition }: { competition: Competition }) {
  const { t } = useTranslation();
  const entries = useMemo(() => allEntries(competition), [competition]);
  const stage = competition.stages.find((s) => s.type === 'bracket' || s.type === 'pool');
  if (!stage) return null;
  const ties = tiesFromStage(stage, entries, t);
  if (ties.length === 0) return <Text style={dv.emptyText}>{t('no_fixtures_yet')}</Text>;
  return (
    <View>
      {ties.map((tie) => (
        <View key={tie.id} style={{ marginBottom: space.md }}>
          <TieSheetView
            teamAName={tie.teamAName}
            teamBName={tie.teamBName}
            scoreA={tie.scoreA}
            scoreB={tie.scoreB}
            decided={tie.decided}
            rubbers={tie.rubbers}
          />
        </View>
      ))}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Custom — one section per stage, in order, each mounting its own      */
/* family's renderer.                                                    */
/* ------------------------------------------------------------------ */
function CustomBody({ competition, youEntryId }: { competition: Competition; youEntryId?: string }) {
  const { t } = useTranslation();
  const entries = useMemo(() => allEntries(competition), [competition]);
  const stages = [...competition.stages].sort((a, b) => a.order - b.order);
  return (
    <View>
      {stages.map((stage, i) => (
        <View key={stage.id} style={{ marginBottom: space.md }}>
          <Text style={dv.sectionTitle}>{t('custom_stage_label', { n: fmtNum(i + 1) })}</Text>
          <StageBody competitionId={competition.id} stage={stage} entries={entries} youEntryId={youEntryId} />
        </View>
      ))}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Participants — stage 8.8 B2. Deduped by member user ids: box league  */
/* cycle rollover and the bracket family's Entry-copy patterns can give */
/* the same real participant more than one Entry row across stages/     */
/* cycles, which would otherwise list them twice.                       */
/* ------------------------------------------------------------------ */
function ParticipantsSection({ competition }: { competition: Competition }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const entries = allEntries(competition);
  const seen = new Set<string>();
  const distinct: Entry[] = [];
  for (const e of entries) {
    const key = e.memberUserIds.join(',') || e.id;
    if (seen.has(key)) continue;
    seen.add(key);
    distinct.push(e);
  }
  if (distinct.length === 0) return null;
  return (
    <View style={{ marginTop: space.lg }}>
      <Text style={[dv.sectionTitle, { fontFamily: f.bodyBold }]}>{t('participants_label')}</Text>
      <View style={dv.card}>
        {distinct.map((e, i) => (
          <View key={e.id} style={[dv.participantRow, i > 0 && dv.rowDivider]}>
            <Text numberOfLines={1} style={[dv.participantName, { fontFamily: f.body }]}>{e.name ?? '—'}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Fixtures — stage 8.8 B2 read-only display, now (stage 8.9 item 2) the */
/* real reporting surface: the only score-reporting UI in the app was    */
/* chat-driven (src/store/chat.ts's postScore, tied to a conversation),  */
/* which never existed for bracket/pool/team/box fixtures. Reuses the    */
/* exact same generic POST /fixtures/:id/result[/confirm|/dispute]       */
/* endpoints the chat flow already calls — one reporting surface for     */
/* every format family, including Team's rubbers (listed here as their   */
/* own rows, same as any other fixture, rather than a second bespoke     */
/* reporting UI inside TieSheetView).                                    */
/* ------------------------------------------------------------------ */
function FixturesSection({
  competition,
  viewerUserId,
  onChanged,
}: {
  competition: Competition;
  viewerUserId?: string;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [disputeTarget, setDisputeTarget] = useState<string | null>(null);
  const confirmFixtureResult = useCompetitionsStore((s) => s.confirmFixtureResult);
  const disputeFixtureResult = useCompetitionsStore((s) => s.disputeFixtureResult);
  const entries = allEntries(competition);
  const fixtures = competition.stages
    .flatMap((s) => s.fixtures)
    .filter((fx) => fx.entryAId && fx.entryBId)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  if (fixtures.length === 0) return null;

  const isParticipant = (fx: Fixture) => {
    if (!viewerUserId) return false;
    const a = entries.find((e) => e.id === fx.entryAId);
    const b = entries.find((e) => e.id === fx.entryBId);
    return (a?.memberUserIds ?? []).includes(viewerUserId) || (b?.memberUserIds ?? []).includes(viewerUserId);
  };
  const isOrganizer = !!viewerUserId && viewerUserId === competition.createdByUserId;

  const run = (fixtureId: string, action: () => Promise<void>) => {
    if (busyId) return;
    setBusyId(fixtureId);
    action()
      .then(() => {
        useToastStore.getState().show('action_done_toast', 'info');
        onChanged();
      })
      .catch(() => {
        // network/validation errors are already toasted by the api client
      })
      .finally(() => setBusyId(null));
  };

  return (
    <View style={{ marginTop: space.lg }}>
      <Text style={[dv.sectionTitle, { fontFamily: f.bodyBold }]}>{t('fixtures_label')}</Text>
      <View style={dv.card}>
        {fixtures.map((fx, i) => {
          const aName = nameFor(entries, fx.entryAId) ?? '—';
          const bName = nameFor(entries, fx.entryBId) ?? '—';
          const sets = fx.result?.scoreJson?.sets;
          const statusText =
            fx.status === 'walkover'
              ? '—'
              : sets
                ? sets.map((s) => `${fmtNum(s.a)}-${fmtNum(s.b)}`).join(' ')
                : fx.scheduledAt
                  ? fmtDate(new Date(fx.scheduledAt), { day: '2-digit', month: 'short' })
                  : '—';
          const canReport = !fx.result && fx.status !== 'walkover' && fx.status !== 'voided' && isParticipant(fx);
          const canConfirmOrDispute =
            !!fx.result &&
            !fx.result.confirmedByUserId &&
            !fx.result.disputedAt &&
            (isOrganizer || (isParticipant(fx) && fx.result.reportedByUserId !== viewerUserId));
          const awaitingConfirmationFromOther =
            !!fx.result && !fx.result.confirmedByUserId && !fx.result.disputedAt && !canConfirmOrDispute;
          return (
            <View key={fx.id} style={[dv.fixtureRow, i > 0 && dv.rowDivider]}>
              <Text numberOfLines={1} style={[dv.fixturePair, { fontFamily: f.body }]}>
                {aName} <Text style={{ color: color.ink3 }}>{t('vs')}</Text> {bName}
              </Text>
              {canReport ? (
                <Pressable
                  style={dv.smallBtn}
                  onPress={() => router.push({
                    pathname: '/competition/report-result',
                    params: { competitionId: competition.id, fixtureId: fx.id },
                  })}
                >
                  <Text style={dv.smallBtnText}>{t('report_result_btn')}</Text>
                </Pressable>
              ) : canConfirmOrDispute ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Text style={[dv.fixtureStatus, { marginEnd: 6 }]}>{statusText}</Text>
                  <Pressable
                    style={dv.smallBtn}
                    disabled={busyId === fx.id}
                    onPress={() => run(fx.id, () => confirmFixtureResult(fx.id))}
                  >
                    <Text style={dv.smallBtnText}>{t('confirm_result_btn')}</Text>
                  </Pressable>
                  <Pressable
                    style={[dv.smallBtn, dv.smallBtnGhost]}
                    disabled={busyId === fx.id}
                    onPress={() => setDisputeTarget(fx.id)}
                  >
                    <Text style={[dv.smallBtnText, dv.smallBtnGhostText]}>{t('dispute_result_btn')}</Text>
                  </Pressable>
                </View>
              ) : fx.result?.disputedAt ? (
                <Text style={dv.fixtureStatus}>{t('result_disputed_badge')}</Text>
              ) : awaitingConfirmationFromOther ? (
                <Text style={dv.fixtureStatus}>{t('result_awaiting_confirmation')}</Text>
              ) : (
                <Text style={dv.fixtureStatus}>{statusText}</Text>
              )}
            </View>
          );
        })}
      </View>
      <ConfirmDialog
        visible={!!disputeTarget}
        title={t('dispute_result_confirm_title')}
        confirmLabel={t('dispute_result_btn')}
        destructive
        onCancel={() => setDisputeTarget(null)}
        onConfirm={() => {
          const id = disputeTarget!;
          setDisputeTarget(null);
          run(id, () => disputeFixtureResult(id));
        }}
      />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Organizer-only management strip — stage 8.8 B2. Gated on             */
/* Competition.createdByUserId (the same check the backend itself uses  */
/* for closeBoxLeagueCycle), not the managed-communities heuristic —    */
/* that heuristic answers "can this person create competitions for this */
/* community", a different question from "is this person the organizer */
/* of this specific competition".                                       */
/* ------------------------------------------------------------------ */
function OrganizerActions({ competition, onChanged }: { competition: Competition; onChanged: () => void }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const [busy, setBusy] = useState(false);
  const closeBoxLeagueCycle = useCompetitionsStore((s) => s.closeBoxLeagueCycle);
  const advanceToKnockout = useCompetitionsStore((s) => s.advanceToKnockout);
  const endLadderCycle = useCompetitionsStore((s) => s.endLadderCycle);
  const approveRegistration = useCompetitionsStore((s) => s.approveRegistration);
  const declineRegistration = useCompetitionsStore((s) => s.declineRegistration);

  const actions: { key: string; label: string; run: () => Promise<void> }[] = [];

  if (competition.formatType === 'box') {
    actions.push({
      key: 'close-cycle',
      label: t('close_cycle_btn'),
      run: () => closeBoxLeagueCycle(competition.id),
    });
  }

  const poolStage = competition.stages.find(
    (s) => s.type === 'pool' && (s.config as Record<string, unknown>).variant === 'groupKnockout',
  );
  const hasKnockoutStage = competition.stages.some((s) => s.type === 'bracket');
  if (poolStage && !hasKnockoutStage) {
    const advancingPerGroup = ((poolStage.config as Record<string, unknown>).advancingPerGroup as number) ?? 2;
    actions.push({
      key: 'advance-knockout',
      label: t('advance_to_knockout_btn'),
      run: () => advanceToKnockout(poolStage.id, advancingPerGroup),
    });
  }

  const ladderStage = competition.stages.find((s) => s.type === 'ladder');
  const ladderConfig = ladderStage?.config as Record<string, unknown> | undefined;
  if (ladderStage && ladderConfig?.endOfCycleFormat === 'topNKnockout' && !hasKnockoutStage) {
    const topN = (ladderConfig.topNKnockoutSize as number) ?? 8;
    actions.push({
      key: 'end-ladder-cycle',
      label: t('end_ladder_cycle_btn'),
      run: () => endLadderCycle(ladderStage.id, topN),
    });
  }

  // Stage 8.9 — pending approval requests and the current waitlist, per
  // the 8.9 brief's "visible in the management strip... with
  // approve/reject actions". Rendered independently of `actions` above
  // (a competition can have registration requests to review with no
  // cycle/knockout action available at all).
  const pendingEntries = competition.stages.flatMap((s) => s.entries.filter((e) => e.status === 'pending'));
  const waitlistedEntries = competition.stages
    .flatMap((s) => s.entries.filter((e) => e.status === 'waitlisted'))
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const disputedCount = competition.stages
    .flatMap((s) => s.fixtures)
    .filter((fx) => fx.result?.disputedAt).length;

  if (actions.length === 0 && pendingEntries.length === 0 && waitlistedEntries.length === 0 && disputedCount === 0) {
    return null;
  }

  const run = async (action: (typeof actions)[number]) => {
    if (busy) return;
    setBusy(true);
    try {
      await action.run();
      useToastStore.getState().show('action_done_toast', 'info');
      onChanged();
    } catch {
      // network errors are already toasted by the api client
    } finally {
      setBusy(false);
    }
  };

  const runEntry = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      useToastStore.getState().show('action_done_toast', 'info');
      onChanged();
    } catch {
      // network errors are already toasted by the api client
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ marginTop: space.lg }}>
      <Text style={[dv.sectionTitle, { fontFamily: f.bodyBold }]}>{t('organizer_actions_label')}</Text>
      {actions.length > 0 ? (
        <View style={dv.actionRow}>
          {actions.map((a) => (
            <Pressable
              key={a.key}
              style={dv.actionBtn}
              disabled={busy}
              onPress={() => {
                if (a.key === 'close-cycle') {
                  Alert.alert(t('close_cycle_confirm_title'), undefined, [
                    { text: t('danger_cancel'), style: 'cancel' },
                    { text: t('close_cycle_btn'), onPress: () => run(a) },
                  ]);
                } else {
                  run(a);
                }
              }}
            >
              <Text style={[dv.actionBtnText, { fontFamily: f.bodyBold }]}>{a.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {pendingEntries.length > 0 ? (
        <View style={{ marginTop: space.md }}>
          <Text style={dv.subLabel}>{t('pending_requests_label')}</Text>
          <View style={dv.card}>
            {pendingEntries.map((e, i) => (
              <View key={e.id} style={[dv.fixtureRow, i > 0 && dv.rowDivider]}>
                <Text numberOfLines={1} style={[dv.fixturePair, { fontFamily: f.body }]}>{e.name ?? '—'}</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Pressable
                    style={dv.smallBtn}
                    disabled={busy}
                    onPress={() => runEntry(() => approveRegistration(competition.id, e.id))}
                  >
                    <Text style={dv.smallBtnText}>{t('approve_btn')}</Text>
                  </Pressable>
                  <Pressable
                    style={[dv.smallBtn, dv.smallBtnGhost]}
                    disabled={busy}
                    onPress={() => runEntry(() => declineRegistration(competition.id, e.id))}
                  >
                    <Text style={[dv.smallBtnText, dv.smallBtnGhostText]}>{t('decline_btn')}</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {waitlistedEntries.length > 0 ? (
        <View style={{ marginTop: space.md }}>
          <Text style={dv.subLabel}>{t('registration_waitlist_section_label')}</Text>
          <View style={dv.card}>
            {waitlistedEntries.map((e, i) => (
              <View key={e.id} style={[dv.fixtureRow, i > 0 && dv.rowDivider]}>
                <Text numberOfLines={1} style={[dv.fixturePair, { fontFamily: f.body }]}>
                  {t('registration_waitlist_position', { n: fmtNum(i + 1) })} · {e.name ?? '—'}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <DisputedResultsList competition={competition} />
    </View>
  );
}

/**
 * Stage 8.9 item 2.4 — organizer-only "Disputed results" list, opening
 * report-result in override mode (bypassing the two-sided confirm
 * entirely — for walkovers, no-shows, and genuine disputes). Kept as its
 * own small component rather than folded into OrganizerActions' `actions`
 * array, since it needs per-fixture entries data OrganizerActions doesn't
 * otherwise compute.
 */
function DisputedResultsList({ competition }: { competition: Competition }) {
  const { t } = useTranslation();
  const f = useFonts2();
  const router = useRouter();
  const entries = allEntries(competition);
  const disputed = competition.stages
    .flatMap((s) => s.fixtures)
    .filter((fx) => fx.result?.disputedAt);
  if (disputed.length === 0) return null;
  return (
    <View style={{ marginTop: space.md }}>
      <Text style={dv.subLabel}>{t('disputed_results_label')}</Text>
      <View style={dv.card}>
        {disputed.map((fx, i) => (
          <View key={fx.id} style={[dv.fixtureRow, i > 0 && dv.rowDivider]}>
            <Text numberOfLines={1} style={[dv.fixturePair, { fontFamily: f.body }]}>
              {nameFor(entries, fx.entryAId) ?? '—'} <Text style={{ color: color.ink3 }}>{t('vs')}</Text> {nameFor(entries, fx.entryBId) ?? '—'}
            </Text>
            <Pressable
              style={dv.smallBtn}
              onPress={() => router.push({
                pathname: '/competition/report-result',
                params: { competitionId: competition.id, fixtureId: fx.id, mode: 'organizer' },
              })}
            >
              <Text style={dv.smallBtnText}>{t('override_result_btn')}</Text>
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Header                                                               */
/* ------------------------------------------------------------------ */
function RegistrationBadges({ competition }: { competition: Competition }) {
  const { t } = useTranslation();
  const reg = competition.registrationConfig;
  if (!reg) return null;
  const label =
    reg.mode === 'invite' ? t('registration_status_invite')
      : reg.mode === 'approval' ? t('registration_status_approval')
        : t('registration_status_open');
  return (
    <View style={dv.regRow}>
      <View style={dv.regBadge}><Text style={dv.regBadgeText}>{label}</Text></View>
      {reg.capacity ? (
        <View style={dv.regBadge}><Text style={dv.regBadgeText}>{t('registration_capacity_label', { n: fmtNum(reg.capacity) })}</Text></View>
      ) : null}
      {reg.waitlist ? (
        <View style={dv.regBadge}><Text style={dv.regBadgeText}>{t('registration_waitlist_badge')}</Text></View>
      ) : null}
    </View>
  );
}

/**
 * Stage 8.9 item 1 — the header registration action, live for the first
 * time (previously read-only, per the 8.8 resolution's documented gap:
 * "no backend endpoint exists for a player to join/leave"). Renders
 * whichever of Join / Request-to-join / Waitlisted (with queue position)
 * / Withdraw matches the viewer's own (most recent, in case of a
 * withdraw-then-rejoin) Entry — approval-pending and waitlisted render
 * as visually distinct badges, not just a relabeled button, since neither
 * is an action the viewer can take right now.
 */
function RegistrationAction({
  competition,
  viewerUserId,
  onChanged,
}: {
  competition: Competition;
  viewerUserId?: string;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const joinCompetition = useCompetitionsStore((s) => s.joinCompetition);
  const leaveCompetition = useCompetitionsStore((s) => s.leaveCompetition);

  if (!viewerUserId || competition.createdByUserId === viewerUserId) return null;

  const myEntry = allEntries(competition)
    .filter((e) => e.memberUserIds.includes(viewerUserId))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

  const run = (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    action()
      .then(() => {
        useToastStore.getState().show('action_done_toast', 'info');
        onChanged();
      })
      .catch(() => {
        // network/validation errors are already toasted by the api client
      })
      .finally(() => setBusy(false));
  };

  if (myEntry?.status === 'active') {
    return (
      <>
        <Pressable style={dv.regActionBtn} disabled={busy} onPress={() => setConfirmOpen(true)}>
          <Text style={dv.regActionBtnText}>{t('registration_withdraw_btn')}</Text>
        </Pressable>
        <ConfirmDialog
          visible={confirmOpen}
          title={t('registration_withdraw_confirm_title')}
          confirmLabel={t('registration_withdraw_btn')}
          destructive
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => {
            setConfirmOpen(false);
            run(() => leaveCompetition(competition.id));
          }}
        />
      </>
    );
  }
  if (myEntry?.status === 'pending') {
    return (
      <View style={dv.regBadge}>
        <Text style={dv.regBadgeText}>{t('registration_pending_badge')}</Text>
      </View>
    );
  }
  if (myEntry?.status === 'waitlisted') {
    const stage = competition.stages.find((s) => s.id === myEntry.stageId);
    const waitlist = (stage?.entries ?? [])
      .filter((e) => e.status === 'waitlisted')
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    const position = waitlist.findIndex((e) => e.id === myEntry.id) + 1;
    return (
      <View style={dv.regBadge}>
        <Text style={dv.regBadgeText}>{t('registration_waitlist_position', { n: fmtNum(Math.max(position, 1)) })}</Text>
      </View>
    );
  }

  const mode = competition.registrationConfig?.mode ?? 'open';
  if (mode === 'invite' && !(competition.registrationConfig?.invitedUserIds ?? []).includes(viewerUserId)) {
    return <Text style={dv.regNote}>{t('registration_invite_only_note')}</Text>;
  }
  return (
    <Pressable style={dv.regActionBtn} disabled={busy} onPress={() => run(() => joinCompetition(competition.id))}>
      <Text style={dv.regActionBtnText}>{mode === 'approval' ? t('registration_request_btn') : t('registration_join_btn')}</Text>
    </Pressable>
  );
}

function DetailHero({
  competition,
  viewerUserId,
  onChanged,
}: {
  competition: Competition;
  viewerUserId?: string;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const f = useFonts2();
  const { data: community } = useCommunityQuery(competition.communityId ?? undefined);

  return (
    <View style={dv.hero}>
      <View style={dv.heroTagRow}>
        <Text style={dv.heroTag}>{t(`sport_${competition.sportId}`)} · {t(`fmt_engine_${competition.formatType}`)}</Text>
      </View>
      <Text numberOfLines={2} style={[dv.heroName, { fontFamily: f.display }]}>{competition.name}</Text>
      {community ? <Text style={[dv.heroSub, { fontFamily: f.body }]}>{community.name}</Text> : null}
      <Text style={[dv.heroSub, { fontFamily: f.body }]}>
        {fmtDate(new Date(competition.createdAt), { day: '2-digit', month: 'short', year: 'numeric' })}
      </Text>
      <RegistrationBadges competition={competition} />
      <RegistrationAction competition={competition} viewerUserId={viewerUserId} onChanged={onChanged} />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Screen                                                               */
/* ------------------------------------------------------------------ */
export default function CompetitionDetail() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const viewerUserId = useAuthStore((s) => s.user?.id);
  const competition = useCompetitionsStore((s) => s.byId[id]);
  const fetchCompetition = useCompetitionsStore((s) => s.fetchCompetition);

  useEffect(() => {
    if (id) fetchCompetition(id).catch(() => {});
  }, [id, fetchCompetition]);

  const youEntryId = useMemo(() => {
    if (!competition || !viewerUserId) return undefined;
    return allEntries(competition).find((e) => e.memberUserIds.includes(viewerUserId))?.id;
  }, [competition, viewerUserId]);

  if (!competition) {
    return (
      <Screen>
        <StepHeader onBack={() => router.back()} safeTop />
        <Skeleton width="70%" height={19} style={{ marginBottom: space.sm }} />
        <Skeleton width="40%" height={13} style={{ marginBottom: space.lg }} />
        <Skeleton width="100%" height={120} style={{ marginBottom: space.md }} />
        <Skeleton width="100%" height={60} style={{ marginBottom: space.sm }} />
        <Skeleton width="100%" height={60} />
      </Screen>
    );
  }

  const isOrganizer = !!viewerUserId && viewerUserId === competition.createdByUserId;
  const refresh = () => { fetchCompetition(competition.id).catch(() => {}); };

  return (
    <Screen>
      <StepHeader title={competition.name} onBack={() => router.back()} safeTop />
      <DetailHero competition={competition} viewerUserId={viewerUserId} onChanged={refresh} />
      {competition.formatType === 'ladder' ? (
        <LadderView competitionId={competition.id} stageId={competition.stages[0]?.id} />
      ) : competition.formatType === 'bracket' ? (
        <BracketFamilyBody competition={competition} youEntryId={youEntryId} />
      ) : competition.formatType === 'box' ? (
        <BoxLeagueBody competition={competition} youEntryId={youEntryId} />
      ) : competition.formatType === 'team' ? (
        <TeamBody competition={competition} />
      ) : competition.formatType === 'custom' ? (
        <CustomBody competition={competition} youEntryId={youEntryId} />
      ) : (
        // league / pool (round robin, group+knockout, swiss)
        <StageBody
          competitionId={competition.id}
          stage={competition.stages[0]}
          entries={allEntries(competition)}
          youEntryId={youEntryId}
        />
      )}
      {isOrganizer ? <OrganizerActions competition={competition} onChanged={refresh} /> : null}
      <ParticipantsSection competition={competition} />
      <FixturesSection competition={competition} viewerUserId={viewerUserId} onChanged={refresh} />
    </Screen>
  );
}

const dv = StyleSheet.create({
  hero: {
    backgroundColor: color.court, borderRadius: radius.card, padding: space.lg, marginBottom: space.md,
  },
  heroTagRow: { flexDirection: 'row' },
  heroTag: { fontSize: 10, color: color.ball, textTransform: 'uppercase', letterSpacing: 0.8 },
  heroName: { fontSize: 20, color: color.white, marginTop: 4 },
  heroSub: { fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  regRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.sm },
  regBadge: {
    backgroundColor: 'rgba(16,22,27,0.35)', borderRadius: radius.chip,
    paddingVertical: 4, paddingHorizontal: 9, marginTop: space.sm, alignSelf: 'flex-start',
  },
  regBadgeText: { fontSize: 10, color: 'rgba(255,255,255,0.9)' },
  regActionBtn: {
    backgroundColor: color.ball, borderRadius: radius.btn,
    paddingVertical: 10, paddingHorizontal: 16, marginTop: space.sm, alignSelf: 'flex-start',
  },
  regActionBtnText: { fontSize: 12.5, color: color.ink, fontWeight: '600' },
  regNote: { fontSize: 11.5, color: 'rgba(255,255,255,0.75)', marginTop: space.sm },
  sectionTitle: { fontSize: 13, color: color.ink2, marginTop: space.md, marginBottom: 8 },
  tabRow: { flexDirection: 'row', gap: space.sm, marginBottom: space.sm, flexWrap: 'wrap' },
  tab: {
    fontSize: 11.5, color: color.ink2, borderWidth: 1, borderColor: color.line,
    borderRadius: radius.chip, paddingVertical: 6, paddingHorizontal: 12, overflow: 'hidden',
  },
  tabActive: { backgroundColor: color.ink, color: color.white, borderColor: color.ink },
  archivedBadge: { fontSize: 10, color: color.ink3, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: space.sm },
  emptyText: { fontSize: 12.5, color: color.ink3, paddingVertical: space.md, textAlign: 'center' },
  card: {
    backgroundColor: color.card, borderWidth: 1, borderColor: color.line, borderRadius: radius.card, overflow: 'hidden',
  },
  rowDivider: { borderTopWidth: 1, borderTopColor: color.line },
  participantRow: { paddingHorizontal: space.md, paddingVertical: 10 },
  participantName: { fontSize: 13, color: color.ink },
  fixtureRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm,
    paddingHorizontal: space.md, paddingVertical: 10,
  },
  fixturePair: { flex: 1, fontSize: 12.5, color: color.ink },
  fixtureStatus: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 11, color: color.ink2, writingDirection: 'ltr' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  actionBtn: {
    backgroundColor: color.court, borderRadius: radius.btn, paddingVertical: 10, paddingHorizontal: 14,
  },
  actionBtnText: { fontSize: 12.5, color: color.white },
  subLabel: { fontSize: 11.5, color: color.ink3, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 },
  smallBtn: { backgroundColor: color.court, borderRadius: radius.chip, paddingVertical: 6, paddingHorizontal: 12 },
  smallBtnGhost: { backgroundColor: color.card, borderWidth: 1, borderColor: color.line },
  smallBtnText: { fontSize: 11.5, color: color.white },
  smallBtnGhostText: { color: color.ink2 },
});
