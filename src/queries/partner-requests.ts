/**
 * Roadmap V2 follow-up — real Partner Finder (GET/POST /partner-requests),
 * replacing src/store/chat.ts's fully local/simulated implementation
 * (`simulateApplicant` had no real-world equivalent and is dropped
 * outright, not ported — a real applicant is just another real user
 * calling the apply mutation below).
 *
 * Player Connection & Game Discovery v1 §9.2/§9.4 — withdraw/remove/cancel
 * mutations added alongside the existing apply/accept ones.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/api/client';
import { PartnerRequestPurpose, WirePartnerRequest } from '@/api/types';

const LIST_QUERY_KEY = ['partner-requests'] as const;

export function usePartnerRequestsQuery(sportId?: string) {
  return useQuery({
    queryKey: [...LIST_QUERY_KEY, sportId ?? ''],
    queryFn: () => {
      const qs = sportId ? `?sportId=${encodeURIComponent(sportId)}` : '';
      return apiFetch<WirePartnerRequest[]>(`/partner-requests${qs}`);
    },
  });
}

export interface CreatePartnerRequestInput {
  sportId: string;
  purpose?: PartnerRequestPurpose;
  levelMin: number;
  levelMax: number;
  scheduledAt: string;
  venueId?: string;
  city?: string;
  format: 'singles' | 'doubles' | 'mixedDoubles';
  playersNeeded: number;
}

export function useCreatePartnerRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePartnerRequestInput) =>
      apiFetch<WirePartnerRequest>('/partner-requests', { method: 'POST', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: LIST_QUERY_KEY });
    },
  });
}

export function useApplyPartnerRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) =>
      apiFetch<WirePartnerRequest>(`/partner-requests/${requestId}/apply`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: LIST_QUERY_KEY });
    },
  });
}

export function useAcceptPartnerRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, applicantUserId }: { requestId: string; applicantUserId: string }) =>
      apiFetch<WirePartnerRequest>(`/partner-requests/${requestId}/accept/${applicantUserId}`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: LIST_QUERY_KEY });
    },
  });
}

/** §9.2 — an applicant or already-accepted participant removes themselves. */
export function useWithdrawPartnerRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) =>
      apiFetch<WirePartnerRequest>(`/partner-requests/${requestId}/withdraw`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: LIST_QUERY_KEY });
    },
  });
}

/** §9.2 — creator-only removal of an already-accepted participant. */
export function useRemovePartnerRequestParticipantMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, targetUserId }: { requestId: string; targetUserId: string }) =>
      apiFetch<WirePartnerRequest>(`/partner-requests/${requestId}/remove/${targetUserId}`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: LIST_QUERY_KEY });
    },
  });
}

/** §13 — creator-only, cancels the whole request outright. */
export function useCancelPartnerRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) =>
      apiFetch<WirePartnerRequest>(`/partner-requests/${requestId}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: LIST_QUERY_KEY });
    },
  });
}
