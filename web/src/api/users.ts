import { apiFetch } from './client';
import type { NotificationCategory, ManagedCommunity, MyCommunityRef, SessionUser, SportLevel, UserSearchResult } from './types';

export function getMe(): Promise<SessionUser> {
  return apiFetch('/me');
}

// Onboarding is optional/skippable — every field is optional; calling this
// with an empty body ({}) is a valid "skip for now" (still marks
// onboarded:true, see api/src/users/users.service.ts's completeOnboarding).
export function completeOnboarding(
  input: Partial<{ sports: SportLevel[]; city: string; bio: string; age: number }>,
): Promise<SessionUser> {
  return apiFetch('/me/onboarding', { method: 'PATCH', body: input });
}

export function updateMe(
  input: Partial<{
    name: string;
    username: string;
    bio: string;
    city: string;
    sports: SportLevel[];
    age: number;
    locale: string;
    profileVisibility: 'public' | 'private';
    notifications: Partial<Record<NotificationCategory, boolean>>;
  }>,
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
