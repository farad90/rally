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
}): Promise<Competition> {
  return apiFetch('/competitions', {
    method: 'POST',
    body: { ...input, formatType: 'ladder', entries: [] },
  });
}

export function joinCompetition(competitionId: string): Promise<Entry> {
  return apiFetch(`/competitions/${competitionId}/registration/join`, { method: 'POST' });
}

export function getChallengeableEntryIds(stageId: string, entryId: string): Promise<string[]> {
  return apiFetch(`/stages/${stageId}/challengeable`, { query: { entryId } });
}
