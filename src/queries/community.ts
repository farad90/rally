/**
 * Roadmap V2 B6 — first store migrated from a hand-rolled zustand cache
 * (src/store/community.ts, now removed) to React Query. Chosen as the
 * first of the four stores the roadmap names (chat/competitions/social/
 * community) because it was the smallest and most self-contained — the
 * other three are still open, deliberately not attempted in the same
 * pass (real regression risk if migrated all at once, per this task's
 * own roadmap entry).
 *
 * Query key convention: ['community', id], ['community', id, 'members'],
 * ['communities', 'managed'], ['communities', 'search', search].
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/api/client';
import {
  Community, CommunityPermission, CommunityVisibility, JoinPolicy, ManagedCommunity, Membership, SportId,
} from '@/api/types';

export function useCommunityQuery(id: string | undefined) {
  return useQuery({
    queryKey: ['community', id],
    queryFn: () => apiFetch<Community>(`/communities/${id}`),
    enabled: !!id,
  });
}

export function useCommunityMembersQuery(id: string | undefined) {
  return useQuery({
    queryKey: ['community', id, 'members'],
    queryFn: async () => {
      const [active, requested] = await Promise.all([
        apiFetch<Membership[]>(`/communities/${id}/members?status=active`),
        apiFetch<Membership[]>(`/communities/${id}/members?status=requested`),
      ]);
      return { active, requested };
    },
    enabled: !!id,
  });
}

export function useManagedCommunitiesQuery() {
  return useQuery({
    queryKey: ['communities', 'managed'],
    queryFn: () => apiFetch<ManagedCommunity[]>('/me/communities-managed'),
  });
}

/**
 * Rally UX/Product PRD §6 (Phase 2) — union check across every community
 * the caller Founds/Admins: does at least one of them grant `permission`?
 * Used to filter the `+` menu's Organizer-only actions per-action instead
 * of the old blanket "manages *something*" gate (Founder always passes,
 * since `getMyManagedCommunities` already expands that server-side into
 * the full permission set — see me-aggregates.service.ts).
 */
export function hasManagedPermission(
  managed: ManagedCommunity[] | undefined,
  permission: CommunityPermission,
): boolean {
  return (managed ?? []).some((c) => c.myPermissions.includes(permission));
}

/** Founder-only — promotes a Member to Admin (or edits an existing
 *  Admin's grants). See CommunitiesService.setAdminPermissions. */
export function useSetAdminPermissionsMutation(communityId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { userId: string; permissions: CommunityPermission[] }) =>
      apiFetch<Membership>(`/communities/${communityId}/members/${input.userId}/permissions`, {
        method: 'PATCH',
        body: { permissions: input.permissions },
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['community', communityId, 'members'] });
      void client.invalidateQueries({ queryKey: ['communities', 'managed'] });
    },
  });
}

/** Founder-only — demotes an Admin back to a plain Member. */
export function useRemoveAdminMutation(communityId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) =>
      apiFetch<Membership>(`/communities/${communityId}/members/${userId}/admin`, { method: 'DELETE' }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['community', communityId, 'members'] });
      void client.invalidateQueries({ queryKey: ['communities', 'managed'] });
    },
  });
}

export function useCommunitySearchQuery(search?: string, sport?: string) {
  return useQuery({
    queryKey: ['communities', 'search', search ?? '', sport ?? ''],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (sport) params.set('sport', sport);
      const qs = params.toString();
      return apiFetch<Community[]>(`/communities${qs ? `?${qs}` : ''}`);
    },
  });
}

export function useJoinCommunityMutation(id: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch<Membership>(`/communities/${id}/join`, { method: 'POST' }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['community', id, 'members'] });
    },
  });
}

export interface CreateCommunityInput {
  name: string;
  sports: SportId[];
  visibility?: CommunityVisibility;
  joinPolicy?: JoinPolicy;
}

export function useCreateCommunityMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCommunityInput) =>
      apiFetch<Community>('/communities', { method: 'POST', body: input }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['communities', 'managed'] });
      void client.invalidateQueries({ queryKey: ['communities', 'search'] });
    },
  });
}

export function useLeaveCommunityMutation(id: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch(`/communities/${id}/membership`, { method: 'DELETE' }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['community', id, 'members'] });
    },
  });
}
