import { apiFetch } from './client';
import type { Community, JoinPolicy, Membership } from './types';

export function listCommunities(search?: string, sport?: string): Promise<Community[]> {
  return apiFetch('/communities', { query: { search, sport } });
}

export function getCommunity(id: string): Promise<Community> {
  return apiFetch(`/communities/${id}`);
}

export function getCommunityMembers(id: string): Promise<Membership[]> {
  return apiFetch(`/communities/${id}/members`, { query: { status: 'active' } });
}

export function createCommunity(input: {
  name: string;
  sports: string[];
  visibility?: 'public' | 'private';
  joinPolicy?: JoinPolicy;
}): Promise<Community & { memberships: Membership[] }> {
  return apiFetch('/communities', { method: 'POST', body: input });
}

export function joinCommunity(id: string): Promise<Membership> {
  return apiFetch(`/communities/${id}/join`, { method: 'POST' });
}
