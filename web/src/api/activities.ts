import { apiFetch } from './client';
import type { FeedPage } from './types';

export function getFeed(before?: string, limit = 20): Promise<FeedPage> {
  return apiFetch('/activities', { query: { before, limit } });
}
