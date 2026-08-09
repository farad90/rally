/**
 * Rally UX/Product PRD Phase 4 — Player Traits. Mirrors src/queries/
 * reviews.ts's own shape field-for-field (React Query from the start,
 * same greenfield-read-mostly-data reasoning) — a genuinely separate
 * reputation system, ships ALONGSIDE Review, not a replacement.
 *
 * Query key convention: ['playerTraitAggregate', userId].
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/api/client';
import { PlayerTraitAggregateDto, PlayerTraitTag } from '@/api/types';

export interface SubmitPlayerTraitsInput {
  ratedUserId: string;
  matchRef: string;
  matchRefType: 'fixture' | 'activity';
  traits: PlayerTraitTag[];
}

export function usePlayerTraitAggregateQuery(userId: string | undefined) {
  return useQuery({
    queryKey: ['playerTraitAggregate', userId],
    queryFn: () =>
      apiFetch<PlayerTraitAggregateDto>(`/users/${userId}/player-traits/aggregate`),
    enabled: !!userId,
  });
}

export function useSubmitPlayerTraitsMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: SubmitPlayerTraitsInput) =>
      apiFetch<{ id: string }>('/player-traits', { method: 'POST', body: input }),
    onSuccess: (_data, variables) => {
      void client.invalidateQueries({
        queryKey: ['playerTraitAggregate', variables.ratedUserId],
      });
    },
  });
}
