import { apiFetch } from './client';

export interface AdminFeatureFlag {
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  rolloutPercentage: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFeatureFlag {
  key: string;
  name: string;
  description: string;
  enabled?: boolean;
  rolloutPercentage?: number | null;
}

export interface UpdateFeatureFlag {
  name?: string;
  description?: string;
  enabled?: boolean;
  rolloutPercentage?: number | null;
}

export function listFeatureFlags(): Promise<AdminFeatureFlag[]> {
  return apiFetch<AdminFeatureFlag[]>('/admin/feature-flags');
}

export function createFeatureFlag(dto: CreateFeatureFlag): Promise<AdminFeatureFlag> {
  return apiFetch<AdminFeatureFlag>('/admin/feature-flags', { method: 'POST', body: dto });
}

export function updateFeatureFlag(key: string, dto: UpdateFeatureFlag): Promise<AdminFeatureFlag> {
  return apiFetch<AdminFeatureFlag>(`/admin/feature-flags/${key}`, { method: 'PATCH', body: dto });
}

export function deleteFeatureFlag(key: string): Promise<{ key: string; deleted: boolean }> {
  return apiFetch(`/admin/feature-flags/${key}`, { method: 'DELETE' });
}
