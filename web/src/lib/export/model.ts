/**
 * What an exported image or PDF contains, as plain data with every string
 * already translated. Built from the same response the screen shows, so a
 * hidden result stays hidden, and no phone number can appear (the response
 * carries none).
 */
import { fmtDate, fmtNum, t } from '../../i18n';
import type { Competition, Fixture, Stage } from '../../api/types';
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

export type ExportBlock =
  | { kind: 'title'; name: string; meta: string }
  | { kind: 'heading'; text: string }
  | { kind: 'subheading'; text: string }
  | { kind: 'champion'; text: string }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'matches'; matches: ExportMatch[] }
  /** `part` labels the pages of a draw too big for one PDF page. */
  | { kind: 'bracket'; rounds: ExportRound[]; part: (n: number, total: number) => string };

export interface ExportDoc {
  blocks: ExportBlock[];
  footer: string;
  rtl: boolean;
}

type NameOf = (entryId: string | null) => string;

function match(f: Fixture, name: NameOf): ExportMatch {
  return { sides: [sideOf(f, 'a', name), sideOf(f, 'b', name)], status: statusLabel(f) };
}

function bracketBlocks(stage: Stage, name: NameOf): ExportBlock[] {
  const rounds = byRound(stage.fixtures);
  const last = rounds.length ? rounds[rounds.length - 1][0] : 0;
  const champion = championOf(stage);
  const blocks: ExportBlock[] = [];
  if (champion) blocks.push({ kind: 'champion', text: t('w_t_champion', { name: name(champion) }) });
  blocks.push({
    kind: 'bracket',
    rounds: rounds.map(([round, fixtures]) => ({
      title: stageRoundTitle(stage, round, last),
      matches: fixtures.map((f) => match(f, name)),
    })),
    part: (n, total) => t('w_t_export_part', { n: fmtNum(n), total: fmtNum(total) }),
  });
  return blocks;
}

function poolBlocks(stage: Stage, name: NameOf): ExportBlock[] {
  const groups = groupsOf(stage);
  const blocks: ExportBlock[] = [];
  groups.forEach((ids, i) => {
    blocks.push({
      kind: 'heading',
      text: groups.length > 1 ? t('w_t_group', { n: fmtNum(i + 1) }) : t('w_standings'),
    });
    blocks.push({
      kind: 'table',
      head: ['#', t('w_t_col_player'), t('w_t_col_played'), t('w_t_col_won'), t('w_t_col_lost'), t('w_t_col_points')],
      rows: ids.map((id, rank) => {
        const row = standingRow(stage, id);
        return [
          fmtNum(rank + 1),
          name(id),
          fmtNum(row.wins + row.losses),
          fmtNum(row.wins),
          fmtNum(row.losses),
          fmtNum(row.points),
        ];
      }),
    });
    const members = new Set(ids);
    for (const [round, fixtures] of byRound(stage.fixtures.filter((f) => f.entryAId && members.has(f.entryAId)))) {
      blocks.push({ kind: 'subheading', text: t('w_t_round', { n: fmtNum(round) }) });
      blocks.push({ kind: 'matches', matches: fixtures.map((f) => match(f, name)) });
    }
  });
  return blocks;
}

export function buildExportDoc(
  competition: Competition,
  name: NameOf,
  sportLabel: string,
  rtl: boolean,
  now = new Date(),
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
      blocks.push(...bracketBlocks(stage, name));
    } else {
      blocks.push(...poolBlocks(stage, name));
    }
  }
  return { blocks, footer: t('w_brand'), rtl };
}
