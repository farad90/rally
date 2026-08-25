import { apiFetch } from './client';
import type { ManagedCommunity, MyCommunityRef, SessionUser, SportLevel, UserSearchResult } from './types';

export function getMe(): Promise<SessionUser> {
  return apiFetch('/me');
}

export function completeOnboarding(input: {
  sports: SportLevel[];
  city: string;
  bio: string;
}): Promise<SessionUser> {
  return apiFetch('/me/onboarding', { method: 'PATCH', body: input });
}

export function updateMe(
  input: Partial<{ name: string; username: string; bio: string; city: string; sports: SportLevel[] }>,
): Promise<SessionUser> {
  return apiFetch('/me', { method: 'PATCH', body: input });
}

export function getMyCommunities(userId: string): Promise<MyCommunityRef[]> {
  return apiFetch(`/users/${userId}/communities`);
}

export function getMyManagedCommunities(): Promise<ManagedCommunity[]> {
  return apiFetch('/me/communities-managed');
}

export function searchUsers(q: string): Promise<UserSearchResult[]> {
  return apiFetch('/users/search', { query: { q, excludeSelf: true } });
}
