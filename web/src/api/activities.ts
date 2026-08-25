import { apiFetch } from './client';
import type { FeedPage } from './types';

export function getFeed(before?: string, limit = 20): Promise<FeedPage> {
  return apiFetch('/activities', { query: { before, limit } });
}

export function likeActivity(activityId: string): Promise<{ count: number; likedByMe: boolean }> {
  return apiFetch(`/activities/${activityId}/likes`, { method: 'POST' });
}

export function unlikeActivity(activityId: string): Promise<{ count: number; likedByMe: boolean }> {
  return apiFetch(`/activities/${activityId}/likes`, { method: 'DELETE' });
}
