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

/* ------------------------------------------------------------------ */
/* Stage 5 — Explore/search + Coach (docs/rally-coach-architecture-v2.1) */
/* ------------------------------------------------------------------ */

/** Sport is configuration, not code — every sport-aware screen iterates
 *  SPORT_CONFIGS instead of branching on a literal sport id. */
export type SportId = 'tennis' | 'padel' | 'pickleball';

export interface SportConfig {
  id: SportId;
  nameKey: string; // i18n key, e.g. 'sport_tennis'
  icon: string; // Feather icon name
}

export type LanguageCode = 'en' | 'fa' | 'ar' | 'tr' | 'de';

/**
 * Coach & Student v2.1 §2: one profile, two facets. This is the coach
 * facet's data shape. `rating`, `reviewCount`, `availability`,
 * `studentCountPublic` are RESERVED — schema now, UI never (v1 renders
 * nothing for them; see coach doc §2).
 */
export interface CoachProfile {
  id: string;
  name: string; // UGC
  initials: string;
  tone: string;
  bio: string; // UGC
  city: string; // UGC
  distanceKm: number; // mock distance filter
  sportsCoached: Array<{ sport: SportId; level: number }>;
  experienceYears: number;
  languages: LanguageCode[];
  venues: string[]; // UGC venue names, display-only (no club-page route yet)
  certificationOnFile: boolean;
  // Reserved — v2.1 §2. Never rendered in v1.
  rating?: number;
  reviewCount?: number;
  availability?: unknown;
  studentCountPublic?: boolean;
}

export interface ClubSummary {
  id: string;
  name: string; // UGC
  city: string; // UGC
  distanceKm: number;
  sportIds: SportId[];
}

export interface EventSummary {
  id: string;
  name: string; // UGC
  sport: SportId;
  dayOffset: number;
  hour: number;
  venueName: string; // UGC
  distanceKm: number;
}

export interface VenueSummary {
  id: string;
  name: string; // UGC
  city: string; // UGC
  distanceKm: number;
  courts: number;
}

export type MatchFormat = 'singles' | 'doubles';

/** Partner Finder request — v2 doc §5, lives in the Stage 4 chat store
 *  (acceptance mutates that same store, per the Stage 5 brief). */
export interface PartnerRequest {
  id: string;
  creatorId: string; // 'me' or an OPPONENTS id
  sport: SportId;
  levelMin: number;
  levelMax: number;
  dayOffset: number;
  hour: number;
  venueId: string;
  format: MatchFormat;
  playersNeeded: number;
  applicantIds: string[];
  acceptedIds: string[];
  status: 'open' | 'filled';
  calendarAdded?: boolean; // set true once filled — calendar-entry stub, no real calendar system yet
  createdAt: number;
}
