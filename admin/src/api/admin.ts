import { apiFetch } from './client';

export interface AdminActivity {
  id: string;
  type: string;
  competitionId: string | null;
  communityId: string | null;
  community: { id: string; name: string } | null;
  payload: unknown;
  visibility: string;
  createdAt: string;
  deletedAt: string | null;
  deletedBy: string | null;
}

export interface AdminActivityPage {
  items: AdminActivity[];
  nextBefore: string | null;
}

export interface ActivitySearchParams {
  q?: string;
  type?: string;
  communityId?: string;
  includeDeleted?: boolean;
  before?: string;
  limit?: number;
}

function toQuery(params: ActivitySearchParams): string {
  const usp = new URLSearchParams();
  if (params.q) usp.set('q', params.q);
  if (params.type) usp.set('type', params.type);
  if (params.communityId) usp.set('communityId', params.communityId);
  if (params.includeDeleted) usp.set('includeDeleted', 'true');
  if (params.before) usp.set('before', params.before);
  if (params.limit) usp.set('limit', String(params.limit));
  const qs = usp.toString();
  return qs ? `?${qs}` : '';
}

export function searchActivities(params: ActivitySearchParams): Promise<AdminActivityPage> {
  return apiFetch<AdminActivityPage>(`/admin/activities${toQuery(params)}`);
}

export function getActivity(id: string): Promise<AdminActivity> {
  return apiFetch<AdminActivity>(`/admin/activities/${id}`);
}

export function deleteActivity(id: string): Promise<AdminActivity> {
  return apiFetch<AdminActivity>(`/admin/activities/${id}`, { method: 'DELETE' });
}

export function restoreActivity(id: string): Promise<AdminActivity> {
  return apiFetch<AdminActivity>(`/admin/activities/${id}/restore`, { method: 'POST' });
}
