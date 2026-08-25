import { apiFetch } from './client';
import type { CreatePartnerRequestInput, PartnerRequest } from './types';

export function listPartnerRequests(sportId?: string, status?: string): Promise<PartnerRequest[]> {
  return apiFetch('/partner-requests', { query: { sportId, status } });
}

export function createPartnerRequest(input: CreatePartnerRequestInput): Promise<PartnerRequest> {
  return apiFetch('/partner-requests', { method: 'POST', body: input });
}

export function applyToPartnerRequest(id: string): Promise<PartnerRequest> {
  return apiFetch(`/partner-requests/${id}/apply`, { method: 'POST' });
}

export function acceptPartnerApplicant(id: string, applicantUserId: string): Promise<PartnerRequest> {
  return apiFetch(`/partner-requests/${id}/accept/${applicantUserId}`, { method: 'POST' });
}

export function withdrawFromPartnerRequest(id: string): Promise<PartnerRequest> {
  return apiFetch(`/partner-requests/${id}/withdraw`, { method: 'POST' });
}

export function removePartnerParticipant(id: string, targetUserId: string): Promise<PartnerRequest> {
  return apiFetch(`/partner-requests/${id}/remove/${targetUserId}`, { method: 'POST' });
}

export function cancelPartnerRequest(id: string): Promise<PartnerRequest> {
  return apiFetch(`/partner-requests/${id}/cancel`, { method: 'POST' });
}
