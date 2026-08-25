import { apiFetch } from './client';
import type { ActiveCompetitionEntry, FeedPage, PlayerProfile } from './types';

export interface PublicProfileBasics {
  id: string;
  name: string;
  username: string;
  initials: string;
  tone: string;
  avatarUrl: string | null;
}

/**
 * GET /users/:id/profile always includes at least these "basics" fields
 * regardless of the viewer's visibility tier (see
 * ProfileVisibilityService.getVisibleProfile) — safe to use anywhere we
 * just need a name/avatar to label an Entry's memberUserIds, without
 * caring about the fuller private-profile payload.
 */
export function getPublicProfile(userId: string): Promise<PublicProfileBasics> {
  return apiFetch(`/users/${userId}/profile`);
}

/** Same endpoint, full tiered shape — for the player profile page itself. */
export function getProfile(userId: string): Promise<PlayerProfile> {
  return apiFetch(`/users/${userId}/profile`);
}

export function getProfileMatches(userId: string, before?: string, limit = 10): Promise<FeedPage> {
  return apiFetch(`/users/${userId}/matches`, { query: { before, limit } });
}

export function getProfileActiveCompetitions(userId: string): Promise<ActiveCompetitionEntry[]> {
  return apiFetch(`/users/${userId}/active-competitions`);
}
