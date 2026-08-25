import { useQueries } from '@tanstack/react-query';
import { getPublicProfile, type PublicProfileBasics } from '../api/profiles';

/** Batch-resolves a set of userIds to {name, avatarUrl, ...} for labeling
 * Entry.memberUserIds — the competitions API returns raw ids only. */
export function useUserProfiles(userIds: string[]): Record<string, PublicProfileBasics | undefined> {
  const unique = Array.from(new Set(userIds));
  const results = useQueries({
    queries: unique.map((id) => ({
      queryKey: ['profile-basics', id],
      queryFn: () => getPublicProfile(id),
      staleTime: 5 * 60_000,
    })),
  });
  const map: Record<string, PublicProfileBasics | undefined> = {};
  unique.forEach((id, i) => {
    map[id] = results[i]?.data;
  });
  return map;
}
