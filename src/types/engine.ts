/**
 * Competition Engine primitives — v2 doc §2.1. Types only, one file.
 * All competition mock data from Stage 3 onward is modeled in these
 * shapes (CLAUDE.md "v2 architecture rules"). Not wired to any screen
 * yet — src/components/ladder.tsx and competition.tsx consume these
 * starting with the v2 migration's LadderView step.
 */

export type EntryType = 'player' | 'pair' | 'team';

/** Who competes. A pair/team's memberIds point at player Entry ids. */
export interface Entry {
  id: string;
  type: EntryType;
  name: string; // UGC — player/pair/team display name, never localized
  memberIds?: string[];
  rating?: number;
}

export type StageType = 'bracket' | 'pool' | 'ladder' | 'swiss';

/** A structural unit that generates fixtures. */
export interface Stage {
  id: string;
  type: StageType;
  name: string;
  entryIds: string[];
  standingPolicyId: string;
}

export type FixtureStatus = 'scheduled' | 'unscheduled' | 'reported' | 'confirmed';

/**
 * A contest between two (or more, for round-robin-style pools) entries.
 * NESTABLE: a team tie is a Fixture whose childFixtureIds point at the
 * per-rubber Fixtures that make it up.
 */
export interface Fixture {
  id: string;
  stageId: string;
  entryIds: string[];
  parentFixtureId?: string;
  childFixtureIds?: string[];
  status: FixtureStatus;
  scheduledAt?: string; // ISO
  venueId?: string;
  court?: string;
  result?: { winnerEntryId: string; sets: Array<{ a: number; b: number }> };
}

export type ProgressionRuleType = 'winner-advances' | 'loser-drops' | 'top-n-exit';

/** Routes entries between stages/positions once a stage (or round) resolves. */
export interface ProgressionRule {
  id: string;
  type: ProgressionRuleType;
  fromStageId: string;
  toStageId?: string;
  n?: number; // for 'top-n-exit'
}

export type StandingPolicyType = 'position-swap' | 'points-table' | 'elo' | 'win-loss';

/** How a stage orders its entries. */
export interface StandingPolicy {
  id: string;
  type: StandingPolicyType;
  tiebreakers?: string[];
}
