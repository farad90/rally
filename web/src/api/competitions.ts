import { apiFetch } from './client';
import type { Competition, CompetitionSummary, Entry } from './types';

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
