import { apiFetch } from './client';
import type { Challenge, MyChallenge } from './types';

export function getMyChallenges(status?: string): Promise<MyChallenge[]> {
  return apiFetch('/me/challenges', { query: { status } });
}

export function issueChallenge(
  stageId: string,
  challengerEntryId: string,
  challengedEntryId: string,
): Promise<Challenge> {
  return apiFetch(`/stages/${stageId}/challenges`, {
    method: 'POST',
    body: { challengerEntryId, challengedEntryId },
  });
}

export function respondToChallenge(id: string, accept: boolean): Promise<Challenge> {
  return apiFetch(`/challenges/${id}/respond`, { method: 'POST', body: { accept } });
}

export function cancelChallenge(id: string): Promise<Challenge> {
  return apiFetch(`/challenges/${id}/cancel`, { method: 'POST' });
}
