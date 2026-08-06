/**
 * Player Connection & Game Discovery v1 §11 — Trust & Reviews. React Query
 * from the start (this is a genuinely new subsystem — no legacy zustand
 * store to migrate off, same reasoning C4's feature-flags query gave for
 * why greenfield read-mostly/cacheable data goes straight to Query rather
 * than a hand-rolled store).
 *
 * Query key convention: ['reviewAggregate', userId].
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/api/client';
import { ReviewAggregateDto, ReviewDto } from '@/api/types';

export interface CreateReviewInput {
  reviewedUserId: string;
  matchRef: string;
  matchRefType: 'fixture' | 'activity';
  sportsmanship: number;
  communication: number;
  punctuality: number;
  overall: number;
  wouldPlayAgain: boolean;
}

export function useReviewAggregateQuery(userId: string | undefined) {
  return useQuery({
    queryKey: ['reviewAggregate', userId],
    queryFn: () =>
      apiFetch<ReviewAggregateDto>(`/users/${userId}/reviews/aggregate`),
    enabled: !!userId,
  });
}

export function useCreateReviewMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateReviewInput) =>
      apiFetch<ReviewDto>('/reviews', { method: 'POST', body: input }),
    onSuccess: (_data, variables) => {
      void client.invalidateQueries({
        queryKey: ['reviewAggregate', variables.reviewedUserId],
      });
    },
  });
}
