/**
 * Roadmap V2 follow-up — the real Venue directory (GET/POST /venues),
 * replacing src/store/chat.ts's previously-hardcoded 3-item VENUES mock.
 * Same read-mostly React Query pattern as src/queries/community.ts.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/api/client';
import { Venue } from '@/api/types';

export function venuesQueryKey(search?: string, city?: string) {
  return ['venues', search ?? '', city ?? ''] as const;
}

export function useVenuesQuery(search?: string, city?: string) {
  return useQuery({
    queryKey: venuesQueryKey(search, city),
    queryFn: () => {
      const params = new URLSearchParams();
      if (search) params.set('q', search);
      if (city) params.set('city', city);
      const qs = params.toString();
      return apiFetch<Venue[]>(`/venues${qs ? `?${qs}` : ''}`);
    },
  });
}

export function useVenueQuery(id: string | undefined) {
  return useQuery({
    queryKey: ['venues', 'detail', id],
    queryFn: () => apiFetch<Venue>(`/venues/${id}`),
    enabled: !!id,
  });
}

export interface CreateVenueInput {
  name: string;
  city?: string;
  courts: string[];
  communityId?: string;
}

export function useCreateVenueMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateVenueInput) =>
      apiFetch<Venue>('/venues', { method: 'POST', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['venues'] });
    },
  });
}
