import { apiFetch } from './client';
import type { Venue } from './types';

export function listVenues(q?: string, city?: string): Promise<Venue[]> {
  return apiFetch('/venues', { query: { q, city }, auth: false });
}
