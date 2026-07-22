/**
 * Hand-typed subset of the Rally API surface this bot actually calls —
 * same "no OpenAPI, hand-type against the real controllers" situation
 * src/api/types.ts documents for the mobile app, kept to only the shapes
 * this service needs.
 */
export interface MyCompetitionSummary {
  id: string;
  name: string;
  sportId: string;
  formatType: string;
  communityId: string | null;
  role: 'organizer' | 'player' | 'both';
  stages: Array<{ id: string; type: string; order: number }>;
}

export interface MyChallengeSummary {
  id: string;
  stageId: string;
  competitionId: string;
  competitionName: string;
  status: string;
  createdAt: string;
  respondBy: string;
  direction: 'incoming' | 'outgoing';
  myEntryId: string;
  opponentEntryId: string;
  opponentName: string | null;
}

export interface RallyEntry {
  id: string;
  type: string;
  memberUserIds: string[];
  name: string | null;
}

export interface RallyFixture {
  id: string;
  entryAId: string | null;
  entryBId: string | null;
  status: 'pending' | 'scheduled' | 'played' | 'walkover' | 'voided';
  scheduledAt: string | null;
  result: unknown | null;
}

export interface RallyStage {
  id: string;
  type: string;
  order: number;
  entries: RallyEntry[];
  fixtures: RallyFixture[];
}

export interface RallyCompetition {
  id: string;
  name: string;
  communityId: string | null;
  formatType: string;
  stages: RallyStage[];
}

export interface RallyCommunity {
  id: string;
  name: string;
}

export interface LeaveBalance {
  leaveDaysPerCycle: number;
  daysUsed: number;
  daysRemaining: number;
  activeLeave: { startDate: string; endDate: string } | null;
}
