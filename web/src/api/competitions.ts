import { apiFetch } from './client';
import type { Competition, CompetitionSummary, Entry, MyCompetition, PlaySlot } from './types';

export function getMyCompetitions(): Promise<MyCompetition[]> {
  return apiFetch('/me/competitions');
}

export interface GuestRef {
  guestPlayerId?: string;
  name?: string;
  /** The name in Latin letters, shown when the viewer's language is not Persian. */
  nameEn?: string;
  phone?: string;
}

export interface NewEntry {
  type: 'player' | 'pair';
  memberUserIds: string[];
  guests?: GuestRef[];
  name?: string;
  /** Plays the qualifying round instead of entering the main draw directly. */
  qualifying?: boolean;
  /** Group stage: the group this team plays in (0 = group A). */
  group?: number;
}

export interface NewTournament {
  communityId?: string;
  sportId: string;
  name: string;
  formatType: 'bracket' | 'pool';
  listed: boolean;
  entries: NewEntry[];
  formatRulesConfig: Record<string, unknown>;
  scoringFormatConfig?: Record<string, unknown>;
}

export function createTournament(input: NewTournament): Promise<Competition> {
  // 'invite': the organizer chose the field — nobody with the link can add
  // themselves to a running draw.
  return apiFetch('/competitions', {
    method: 'POST',
    body: { ...input, registrationConfig: { mode: 'invite' } },
  });
}

export function advanceToKnockout(poolStageId: string, advancingPerGroup: number): Promise<unknown> {
  return apiFetch(`/competitions/stages/${poolStageId}/advance-to-knockout`, {
    method: 'POST',
    body: { advancingPerGroup },
  });
}

/** Draws the main draw from a finished qualifying round; returns the new stage id. */
export function advanceQualifiers(qualifyingStageId: string): Promise<unknown> {
  return apiFetch(`/competitions/stages/${qualifyingStageId}/advance-qualifiers`, { method: 'POST' });
}

export function listCompetitions(communityId?: string): Promise<CompetitionSummary[]> {
  return apiFetch('/competitions', { query: { communityId } });
}

export function getCompetition(id: string): Promise<Competition> {
  return apiFetch(`/competitions/${id}`);
}

export function createLadder(input: {
  communityId: string;
  sportId: string;
  name: string;
  entryFormat?: 'player' | 'pair';
}): Promise<Competition> {
  const { entryFormat, ...rest } = input;
  return apiFetch('/competitions', {
    method: 'POST',
    body: {
      ...rest,
      formatType: 'ladder',
      entries: [],
      ...(entryFormat === 'pair' ? { registrationConfig: { entryFormat: 'pair' } } : {}),
    },
  });
}

export function joinCompetition(competitionId: string, partnerUserIds?: string[]): Promise<Entry> {
  return apiFetch(`/competitions/${competitionId}/registration/join`, {
    method: 'POST',
    body: partnerUserIds && partnerUserIds.length > 0 ? { partnerUserIds } : undefined,
  });
}

export function getChallengeableEntryIds(stageId: string, entryId: string): Promise<string[]> {
  return apiFetch(`/stages/${stageId}/challengeable`, { query: { entryId } });
}

export interface OrderOfPlayInput {
  courts: string[];
  matchMinutes: number;
  slots: Array<PlaySlot & { fixtureId: string }>;
}

/** Replaces the whole plan; a match left out becomes unplanned. */
export function saveOrderOfPlay(competitionId: string, input: OrderOfPlayInput): Promise<unknown> {
  return apiFetch(`/competitions/${competitionId}/order-of-play`, { method: 'PUT', body: input });
}

/** The organizer's choice among teams level on points and game difference (first = goes through first). */
export function setTieOrder(stageId: string, entryIds: string[]): Promise<unknown> {
  return apiFetch(`/competitions/stages/${stageId}/tie-order`, { method: 'POST', body: { entryIds } });
}
