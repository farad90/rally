/** Order-of-play helpers shared by the read view and the editor. Times are
 *  venue wall-clock ("16:00") on a calendar day; nothing here uses a time zone. */
import { fmtDate, fmtNum, fmtTime, t } from '../i18n';
import { byRound, groupsOf, isBye, stageRoundTitle } from './tournament';
import type { Competition, Fixture, PlaySlot, PlaySlotKind } from '../api/types';

export const DEFAULT_START = '09:00';
export const DEFAULT_MINUTES = 60;

export const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export const fromMinutes = (total: number): string => {
  const wrapped = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
};

/** Matches that can be placed: not the rubbers inside a team tie, not voided,
 *  and not a bye (a first-round place with no opponent is not played). */
export function planableFixtures(competition: Competition): Fixture[] {
  return [...competition.stages]
    .sort((a, b) => a.order - b.order)
    .flatMap((s) => s.fixtures.filter((f) => !f.parentFixtureId && f.status !== 'voided' && !isBye(f)));
}

/** Where a match sits in play order: its stage, then its round. A match cannot
 *  start before every match with a lower key has finished. */
export function playRank(competition: Competition): Map<string, number> {
  const rank = new Map<string, number>();
  for (const stage of competition.stages) {
    for (const f of stage.fixtures) rank.set(f.id, stage.order * 1000 + (f.round ?? 1));
  }
  return rank;
}

/** "Group 2 · Round 1", "Semifinals" — where a match sits in the competition. */
export function fixtureTitles(competition: Competition): Map<string, string> {
  const titles = new Map<string, string>();
  const multiple = competition.stages.length > 1;
  for (const stage of competition.stages) {
    if (stage.type === 'bracket') {
      const rounds = byRound(stage.fixtures);
      const last = rounds.length ? rounds[rounds.length - 1][0] : 0;
      for (const [round, list] of rounds) {
        for (const f of list) titles.set(f.id, stageRoundTitle(stage, round, last));
      }
    } else {
      const groups = groupsOf(stage);
      const groupOf = new Map(groups.flatMap((ids, i) => ids.map((id) => [id, i + 1] as const)));
      for (const f of stage.fixtures) {
        if (f.parentFixtureId) continue;
        const g = f.entryAId ? groupOf.get(f.entryAId) : undefined;
        const round = t('w_t_round', { n: fmtNum(f.round ?? 1) });
        titles.set(f.id, multiple || groups.length > 1 ? `${t('w_t_group', { n: fmtNum(g ?? 1) })} · ${round}` : round);
      }
    }
  }
  return titles;
}

export interface PlacedFixture {
  fixture: Fixture;
  slot: PlaySlot;
  /** Estimated start, minutes from midnight; "followed by" matches depend on
   *  the ones before them. */
  start: number;
}

/** Estimated starts for one court's day, in play order. */
export function estimateLane(
  items: Array<{ fixture: Fixture; slot: PlaySlot }>,
  matchMinutes: number,
): PlacedFixture[] {
  let prevEnd: number | null = null;
  return [...items]
    .sort((a, b) => a.slot.seq - b.slot.seq)
    .map(({ fixture, slot }) => {
      const stated = slot.time ? toMinutes(slot.time) : null;
      const start: number =
        slot.kind === 'at' && stated !== null
          ? stated
          : slot.kind === 'notBefore' && stated !== null
            ? Math.max(prevEnd ?? stated, stated)
            : (prevEnd ?? 0);
      prevEnd = start + matchMinutes;
      return { fixture, slot, start };
    });
}

export interface DayPlan {
  day: string;
  /** One array per court, in court order. */
  lanes: PlacedFixture[][];
}

export function planOf(competition: Competition): { courts: string[]; matchMinutes: number; days: DayPlan[] } {
  const cfg = competition.schedulingConfig ?? {};
  const matchMinutes = cfg.matchMinutes ?? DEFAULT_MINUTES;
  const placed = planableFixtures(competition).flatMap((f) => (f.playSlot ? [{ fixture: f, slot: f.playSlot }] : []));
  const courts = cfg.courts?.length ? cfg.courts : [...new Set(placed.map((p) => p.slot.court))];
  const days = [...new Set(placed.map((p) => p.slot.day))].sort();
  return {
    courts,
    matchMinutes,
    days: days.map((day) => ({
      day,
      lanes: courts.map((court) =>
        estimateLane(
          placed.filter((p) => p.slot.day === day && p.slot.court === court),
          matchMinutes,
        ),
      ),
    })),
  };
}

export const hasPlan = (competition: Competition): boolean =>
  planableFixtures(competition).some((f) => !!f.playSlot);

/** Entries that would be on two courts at overlapping estimated times. */
export function clashes(days: DayPlan[], matchMinutes: number): Set<string> {
  const bad = new Set<string>();
  for (const { lanes } of days) {
    const all = lanes.flat();
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i];
        const b = all[j];
        if (a.slot.court === b.slot.court) continue;
        const overlap = a.start < b.start + matchMinutes && b.start < a.start + matchMinutes;
        if (!overlap) continue;
        const sides = [a.fixture.entryAId, a.fixture.entryBId].filter((x): x is string => !!x);
        if (sides.some((s) => s === b.fixture.entryAId || s === b.fixture.entryBId)) {
          bad.add(a.fixture.id);
          bad.add(b.fixture.id);
        }
      }
    }
  }
  return bad;
}

export function kindLabel(kind: PlaySlotKind, time?: string): string {
  if (kind === 'at') return time ? t('w_op_at', { time: fmtClock(time) }) : '';
  if (kind === 'notBefore') return t('w_op_not_before', { time: time ? fmtClock(time) : '' });
  return t('w_op_followed_by');
}

/** "2026-12-10" as a calendar date in the active locale (local midnight, so no
 *  time zone can move it to another day). */
export function fmtDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return fmtDate(new Date(y, m - 1, d), { weekday: 'short', day: 'numeric', month: 'long' });
}

/** "16:00" with the locale's digits. */
export function fmtClock(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  return fmtTime(new Date(2000, 0, 1, h, m));
}

export const todayISO = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function nextDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const next = new Date(y, m - 1, d + 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
}
