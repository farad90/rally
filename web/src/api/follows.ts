import { apiFetch } from './client';
import type { Follow, FolloweeType } from './types';

export function createFollow(followeeId: string, followeeType: FolloweeType = 'user'): Promise<Follow> {
  return apiFetch('/follows', { method: 'POST', body: { followeeType, followeeId } });
}

export function acceptFollow(id: string): Promise<Follow> {
  return apiFetch(`/follows/${id}/accept`, { method: 'POST' });
}

export function declineFollow(id: string): Promise<{ ok: true }> {
  return apiFetch(`/follows/${id}/decline`, { method: 'POST' });
}

export interface FollowRequest {
  id: string;
  createdAt: string;
  follower: { id: string; name: string; username: string; initials: string; tone: string; avatarUrl: string | null };
}

export function getFollowRequests(): Promise<FollowRequest[]> {
  return apiFetch('/follows/requests');
}

export function unfollow(id: string): Promise<{ ok: true }> {
  return apiFetch(`/follows/${id}`, { method: 'DELETE' });
}

/** Omit userId for the caller's own following list. */
export function getFollowing(userId?: string): Promise<Follow[]> {
  return apiFetch('/follows/following', { query: { userId } });
}

export function getFollowers(followeeType: FolloweeType, followeeId: string): Promise<Follow[]> {
  return apiFetch('/follows/followers', { query: { followeeType, followeeId } });
}
