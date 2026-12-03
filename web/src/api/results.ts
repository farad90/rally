import { apiFetch } from './client';
import type { FixtureResult } from './types';

export function reportResult(
  fixtureId: string,
  sets: Array<{ you: number; opp: number; tb?: { you: number; opp: number } }>,
): Promise<FixtureResult> {
  return apiFetch(`/fixtures/${fixtureId}/result`, { method: 'POST', body: { sets } });
}

/** Organizer only: enter a result, or correct one. Sets are side A / side B. */
export function overrideResult(
  fixtureId: string,
  sets: Array<{ a: number; b: number; tb?: { a: number; b: number } }>,
): Promise<FixtureResult> {
  return apiFetch(`/fixtures/${fixtureId}/result/override`, { method: 'POST', body: { sets } });
}

export function confirmResult(fixtureId: string): Promise<FixtureResult> {
  return apiFetch(`/fixtures/${fixtureId}/result/confirm`, { method: 'POST' });
}

export function disputeResult(fixtureId: string): Promise<FixtureResult> {
  return apiFetch(`/fixtures/${fixtureId}/result/dispute`, { method: 'POST' });
}
