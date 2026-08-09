/**
 * Rally UX/Product PRD Phase 4 — Active Ladders/Competitions + the
 * Communities list on a profile. Both endpoints (ProfilesController) are
 * tier-gated server-side the same way GET /users/:id/matches is — a
 * private ('none' tier) profile comes back an empty array, never a
 * thrown error.
 */
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/api/client';
import { ActiveCompetitionEntry, ProfileCommunityEntry } from '@/api/types';

export function useActiveCompetitionsQuery(userId: string | undefined) {
  return useQuery({
    queryKey: ['profile', userId, 'active-competitions'],
    queryFn: () => apiFetch<ActiveCompetitionEntry[]>(`/users/${userId}/active-competitions`),
    enabled: !!userId,
  });
}

export function useProfileCommunitiesQuery(userId: string | undefined) {
  return useQuery({
    queryKey: ['profile', userId, 'communities'],
    queryFn: () => apiFetch<ProfileCommunityEntry[]>(`/users/${userId}/communities`),
    enabled: !!userId,
  });
}
