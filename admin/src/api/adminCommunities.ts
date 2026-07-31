import { apiFetch } from './client';

export interface AdminCommunity {
  id: string;
  name: string;
  visibility: string;
  joinPolicy: string;
  telegramGroupId: string | null;
  telegramGroupLanguage: string | null;
  telegramEnabled: boolean;
  createdAt: string;
  _count: { memberships: number };
}

export interface BridgeStatus {
  linked: boolean;
  enabled: boolean;
  groupId: string | null;
  groupLanguage: string | null;
  botConnected: boolean;
  groupTitle?: string | null;
  error: string | null;
}

export interface UpdateCommunityTelegram {
  telegramGroupId?: string | null;
  telegramGroupLanguage?: string | null;
  telegramEnabled?: boolean;
}

export function searchCommunities(q?: string): Promise<AdminCommunity[]> {
  const qs = q ? `?q=${encodeURIComponent(q)}` : '';
  return apiFetch<AdminCommunity[]>(`/admin/communities${qs}`);
}

export function getCommunity(id: string): Promise<AdminCommunity> {
  return apiFetch<AdminCommunity>(`/admin/communities/${id}`);
}

export function updateCommunityTelegram(
  id: string,
  dto: UpdateCommunityTelegram,
): Promise<AdminCommunity> {
  return apiFetch<AdminCommunity>(`/admin/communities/${id}/telegram`, {
    method: 'PATCH',
    body: dto,
  });
}

export function getBridgeStatus(id: string): Promise<BridgeStatus> {
  return apiFetch<BridgeStatus>(`/admin/communities/${id}/telegram/bridge-status`);
}
