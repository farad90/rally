/** Helpers for showing a drawn competition (knockout, league, groups),
 *  shared by the screen and the image/PDF export so they cannot disagree. */
import { currentLocale, fmtNum, t } from '../i18n';
import type { Competition, Entry, EntryPerson, Fixture, SetScore, Stage } from '../api/types';
import { hueFor } from '../components/ui';

/** Persian names stay Persian; every other language shows the Latin spelling
 *  the organizer typed, when there is one. */
export const prefersLatinNames = (): boolean => currentLocale().id !== 'fa' && currentLocale().id !== 'ar';

/** One person's name for the active language. */
export function personName(p: { name: string; nameEn?: string | null }): string {
  return prefersLatinNames() && p.nameEn ? p.nameEn : p.name;
}

/** A guest-containing entry always has a name; a members-only one may not. */
export function entryName(
  entry: Entry,
  profiles: Record<string, { name?: string } | undefined>,
  fallback: string,
): string {
  // The stored name is the players' names joined — rebuild it from the people
  // so each one can use their own Latin spelling. A name the organizer chose
  // for a team does not match and is kept as written.
  const people = entry.people ?? [];
  if (entry.name && prefersLatinNames() && people.length > 0 && people.some((p) => p.nameEn)) {
    const joined = people.map((p) => p.name).join(' + ');
    if (joined === entry.name) return people.map(personName).join(' + ');
  }
  if (entry.name) return entry.name;
  const names = entry.memberUserIds.map((id) => profiles[id]?.name).filter((n): n is string => !!n);
  return names.length ? names.join(' + ') : fallback;
}

/**
 * - `none`: not played
 * - `awaiting`: a player reported it, nobody confirmed yet
 * - `done`: it counts
 * - `hidden`: played, but a private participant's score is not shown to us
 */
export type FixtureState = 'none' | 'awaiting' | 'done' | 'hidden';

export function fixtureState(f: Fixture): FixtureState {
  const r = f.result;
  if (!r) return f.status === 'played' || f.status === 'walkover' ? 'hidden' : 'none';
  if (r.reportedByUserId && !r.confirmedByUserId) return 'awaiting';
  return 'done';
}

export const isSettled = (f: Fixture): boolean => {
  const state = fixtureState(f);
  return state === 'done' || state === 'hidden';
};

/**
 * Groups are not stored: entries that play each other share one. Group 1 holds
 * the top seed (same rule the server uses to draw the knockout). Members come
 * back in standings order.
 */
export function groupsOf(stage: Stage): string[][] {
  const adjacent = new Map<string, string[]>();
  for (const f of stage.fixtures) {
    if (!f.entryAId || !f.entryBId) continue;
    adjacent.set(f.entryAId, [...(adjacent.get(f.entryAId) ?? []), f.entryBId]);
    adjacent.set(f.entryBId, [...(adjacent.get(f.entryBId) ?? []), f.entryAId]);
  }
  const rank = new Map(stage.standingEntries.map((s) => [s.entryId, s.rank]));
  const seed = new Map(stage.entries.map((e) => [e.id, e.seed ?? 0]));

  const seen = new Set<string>();
  const groups: string[][] = [];
  for (const entry of stage.entries) {
    if (seen.has(entry.id)) continue;
    const group: string[] = [];
    const queue = [entry.id];
    while (queue.length) {
      const id = queue.shift()!;
      if (seen.has(id)) continue;
      seen.add(id);
      group.push(id);
      queue.push(...(adjacent.get(id) ?? []));
    }
    groups.push(group.sort((a, b) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0)));
  }
  const firstSeed = (g: string[]) => Math.min(...g.map((id) => seed.get(id) ?? 0));
  return groups.sort((a, b) => firstSeed(a) - firstSeed(b));
}

/** Fixtures of each round, keeping the server's order inside a round. */
export function byRound(fixtures: Fixture[]): Array<[number, Fixture[]]> {
  const rounds = new Map<number, Fixture[]>();
  for (const f of fixtures) {
    if (f.parentFixtureId) continue;
    const round = f.round ?? 1;
    rounds.set(round, [...(rounds.get(round) ?? []), f]);
  }
  return [...rounds.entries()].sort((a, b) => a[0] - b[0]);
}

/** The qualifying round of a knockout: a draw cut off before its final. */
export const isQualifying = (stage: Stage): boolean => stage.config?.bracketSection === 'qualifying';

/** Entries of a qualifying stage that skip it (they are in no match). */
export function directEntryIds(stage: Stage): string[] {
  const playing = new Set(stage.fixtures.flatMap((f) => [f.entryAId, f.entryBId]));
  return stage.entries.filter((e) => !playing.has(e.id)).map((e) => e.id);
}

/** Round heading of a knockout stage; a qualifying round has no semifinal or final. */
export function stageRoundTitle(stage: Stage, round: number, last: number): string {
  return isQualifying(stage) ? t('w_t_qual_round', { n: fmtNum(round) }) : roundTitle(round, last);
}

export function roundTitle(round: number, last: number): string {
  if (round === last) return t('w_t_final');
  if (round === last - 1) return t('w_t_semifinal');
  if (round === last - 2) return t('w_t_quarterfinal');
  return t('w_t_round', { n: fmtNum(round) });
}

/** A first-round place with no opponent. */
export const isBye = (f: Fixture): boolean => f.status === 'walkover' && (!f.entryAId || !f.entryBId);

export function statusLabel(f: Fixture): string | null {
  if (isBye(f)) return null;
  const state = fixtureState(f);
  if (state === 'awaiting') return t('w_t_awaiting');
  if (state === 'hidden') return t('w_t_hidden_result');
  if (f.result?.scoreJson.walkover) return t('w_t_walkover');
  return null;
}

/** What an export needs to draw one player's photo. */
export interface PersonPhoto {
  initials: string;
  color: string;
  url: string | null;
}

export interface MatchSide {
  name: string;
  /** Up to two players; empty when unknown (a bye, not decided yet). */
  photos: PersonPhoto[];
  /** Games per set, already formatted. */
  sets: string[];
  won: boolean;
  /** No player here: a bye, or not decided yet. */
  muted: boolean;
}

/** The games a side won in a set; a tiebreak set reads 6, with its tiebreak points after it: 6(7). */
export function setCell(s: SetScore, side: 'a' | 'b'): string {
  if (!s.tb) return fmtNum(side === 'a' ? s.a : s.b);
  return `6(${fmtNum(side === 'a' ? s.tb.a : s.tb.b)})`;
}

/** A whole set as text: 6-4, or 6-6 (7-5) for a tiebreak. */
export function setText(s: SetScore): string {
  return s.tb ? `6-6 (${fmtNum(s.tb.a)}-${fmtNum(s.tb.b)})` : `${fmtNum(s.a)}-${fmtNum(s.b)}`;
}

export function sideOf(
  f: Fixture,
  side: 'a' | 'b',
  name: (entryId: string) => string,
  people?: (entryId: string) => EntryPerson[],
): MatchSide {
  const entryId = side === 'a' ? f.entryAId : f.entryBId;
  return {
    photos: entryId && people
      ? people(entryId)
          .slice(0, 2)
          .map((p) => ({ initials: p.initials, color: hueFor(p.tone), url: p.avatarUrl }))
      : [],
    name: entryId ? name(entryId) : isBye(f) ? t('w_t_bye') : t('w_t_tbd'),
    sets: (f.result?.scoreJson.sets ?? []).map((s) => setCell(s, side)),
    won: !!entryId && f.result?.winnerEntryId === entryId,
    muted: !entryId,
  };
}

/** Winner of a knockout whose final counts. */
export function championOf(stage: Stage): string | null {
  if (isQualifying(stage)) return null;
  const rounds = byRound(stage.fixtures);
  const final = rounds.length ? rounds[rounds.length - 1][1][0] : undefined;
  return final && isSettled(final) ? (final.result?.winnerEntryId ?? null) : null;
}

export function standingRow(stage: Stage, entryId: string) {
  const standing = stage.standingEntries.find((s) => s.entryId === entryId);
  return {
    wins: standing?.record?.wins ?? 0,
    losses: standing?.record?.losses ?? 0,
    points: standing?.points ?? 0,
    /** Games won minus games lost; a won tiebreak counts as a one-game win (7-6). */
    gameDiff: (standing?.record?.gamesFor ?? 0) - (standing?.record?.gamesAgainst ?? 0),
    /** Level with a neighbour on points and game difference, and nobody has chosen between them. */
    tied: standing?.record?.tied === true,
  };
}

export function formatKey(competition: Competition): 'knockout' | 'groups' | 'league' {
  if (competition.formatType === 'bracket') return 'knockout';
  return competition.stages.some((s) => s.config?.variant === 'groupKnockout') ? 'groups' : 'league';
}

/** Knockout first once it exists — that is where play is. */
export function stagesInViewOrder(competition: Competition): Stage[] {
  const hasKnockout = competition.stages.some((s) => s.type === 'bracket' && s.fixtures.length > 0);
  return [...competition.stages].sort((a, b) => (hasKnockout ? b.order - a.order : a.order - b.order));
}
