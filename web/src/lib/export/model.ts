/**
 * What an exported image or PDF contains, as plain data with every string
 * already translated. Built from the same response the screen shows, so a
 * hidden result stays hidden, and no phone number can appear (the response
 * carries none).
 */
import { fmtDate, fmtNum, t } from '../../i18n';
import type { Competition, EntryPerson, Fixture, Stage } from '../../api/types';
import { fixtureTitles, fmtClock, fmtDay, fromMinutes, kindLabel, planOf } from '../orderOfPlay';
import {
  byRound,
  championOf,
  formatKey,
  groupsOf,
  stageRoundTitle,
  sideOf,
  stagesInViewOrder,
  standingRow,
  statusLabel,
  type MatchSide,
} from '../tournament';

export interface ExportMatch {
  sides: [MatchSide, MatchSide];
  status: string | null;
}

export interface ExportRound {
  title: string;
  matches: ExportMatch[];
}

export interface ExportSlot {
  /** "Starts 09:00", "Not before 11:00", "Followed by". */
  when: string;
  /** Estimated start of a match that waits for another. */
  estimate: string | null;
  title: string;
  match: ExportMatch;
}

export interface ExportDay {
  title: string;
  courts: string[];
  /** Row k holds the k-th match of each court (null where a court has none). */
  rows: Array<Array<ExportSlot | null>>;
}

export type ExportBlock =
  | { kind: 'title'; name: string; meta: string }
  | { kind: 'heading'; text: string }
  | { kind: 'subheading'; text: string }
  | { kind: 'champion'; text: string }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'matches'; matches: ExportMatch[] }
  | { kind: 'orderOfPlay'; days: ExportDay[] }
  /** `part` labels the pages of a draw too big for one PDF page. */
  | { kind: 'bracket'; rounds: ExportRound[]; part: (n: number, total: number) => string };

export interface ExportDoc {
  blocks: ExportBlock[];
  footer: string;
  rtl: boolean;
}

type NameOf = (entryId: string | null) => string;
type PeopleOf = (entryId: string | null) => EntryPerson[];

function match(f: Fixture, name: NameOf, people: PeopleOf): ExportMatch {
  return {
    sides: [sideOf(f, 'a', name, people), sideOf(f, 'b', name, people)],
    status: statusLabel(f),
  };
}

function orderOfPlayBlock(competition: Competition, name: NameOf, people: PeopleOf): ExportBlock | null {
  const plan = planOf(competition);
  if (plan.days.length === 0) return null;
  const titles = fixtureTitles(competition);
  return {
    kind: 'orderOfPlay',
    days: plan.days.map((day) => {
      const height = Math.max(0, ...day.lanes.map((l) => l.length));
      return {
        title: fmtDay(day.day),
        courts: plan.courts,
        rows: Array.from({ length: height }, (_, k) =>
          day.lanes.map((lane) => {
            const item = lane[k];
            if (!item) return null;
            return {
              when: kindLabel(item.slot.kind, item.slot.time),
              estimate: item.slot.kind === 'at' ? null : t('w_op_est', { time: fmtClock(fromMinutes(item.start)) }),
              title: titles.get(item.fixture.id) ?? '',
              match: match(item.fixture, name, people),
            };
          }),
        ),
      };
    }),
  };
}

function bracketBlocks(stage: Stage, name: NameOf, people: PeopleOf): ExportBlock[] {
  const rounds = byRound(stage.fixtures);
  const last = rounds.length ? rounds[rounds.length - 1][0] : 0;
  const champion = championOf(stage);
  const blocks: ExportBlock[] = [];
  if (champion) blocks.push({ kind: 'champion', text: t('w_t_champion', { name: name(champion) }) });
  blocks.push({
    kind: 'bracket',
    rounds: rounds.map(([round, fixtures]) => ({
      title: stageRoundTitle(stage, round, last),
      matches: fixtures.map((f) => match(f, name, people)),
    })),
    part: (n, total) => t('w_t_export_part', { n: fmtNum(n), total: fmtNum(total) }),
  });
  return blocks;
}

/** +3 / -2 / 0 */
function signed(n: number): string {
  return n > 0 ? `+${fmtNum(n)}` : n < 0 ? `-${fmtNum(-n)}` : fmtNum(0);
}

function poolBlocks(stage: Stage, name: NameOf, people: PeopleOf): ExportBlock[] {
  const groups = groupsOf(stage);
  const blocks: ExportBlock[] = [];
  groups.forEach((ids, i) => {
    blocks.push({
      kind: 'heading',
      text: groups.length > 1 ? t('w_t_group', { n: fmtNum(i + 1) }) : t('w_standings'),
    });
    blocks.push({
      kind: 'table',
      head: ['#', t('w_t_col_player'), t('w_t_col_played'), t('w_t_col_won'), t('w_t_col_lost'), t('w_t_col_gd'), t('w_t_col_points')],
      rows: ids.map((id, rank) => {
        const row = standingRow(stage, id);
        return [
          fmtNum(rank + 1),
          name(id),
          fmtNum(row.wins + row.losses),
          fmtNum(row.wins),
          fmtNum(row.losses),
          signed(row.gameDiff),
          fmtNum(row.points),
        ];
      }),
    });
    const members = new Set(ids);
    const fixtures = byRound(stage.fixtures.filter((f) => f.entryAId && members.has(f.entryAId))).flatMap(([, list]) => list);
    if (fixtures.length) blocks.push({ kind: 'matches', matches: fixtures.map((f) => match(f, name, people)) });
  });
  return blocks;
}

export function buildExportDoc(
  competition: Competition,
  name: NameOf,
  sportLabel: string,
  rtl: boolean,
  now = new Date(),
  people: PeopleOf = () => [],
): ExportDoc {
  const date = fmtDate(now, { day: 'numeric', month: 'long', year: 'numeric' });
  const blocks: ExportBlock[] = [
    {
      kind: 'title',
      name: competition.name,
      meta: [sportLabel, t(`w_t_fmt_${formatKey(competition)}`), t('w_t_export_date', { date })].join(' · '),
    },
  ];
  const twoStages = competition.stages.some((s) => s.config?.variant === 'groupKnockout');
  for (const stage of stagesInViewOrder(competition)) {
    if (stage.fixtures.length === 0) continue;
    if (stage.type === 'bracket') {
      if (twoStages) blocks.push({ kind: 'heading', text: t('w_t_knockout') });
      blocks.push(...bracketBlocks(stage, name, people));
    } else {
      blocks.push(...poolBlocks(stage, name, people));
    }
  }
  const plan = orderOfPlayBlock(competition, name, people);
  if (plan) {
    blocks.push({ kind: 'heading', text: t('w_op_title') });
    blocks.push(plan);
  }
  return { blocks, footer: t('w_brand'), rtl };
}
