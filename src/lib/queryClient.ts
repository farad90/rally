/**
 * Roadmap V2 B6 — shared React Query client. One instance for the whole
 * app, created once at module load (not per-render) and provided via
 * QueryClientProvider in app/_layout.tsx.
 *
 * Defaults tuned for a mobile app talking to a real backend, not the
 * library's own web-oriented defaults: `staleTime` > 0 means a screen
 * remounting shortly after another (e.g. navigating back) reuses the
 * cached result instead of re-fetching — this is the actual behavior
 * B6 exists to add, since the old hand-rolled zustand stores had no
 * notion of staleness at all (every mount re-fetched, always). Retries
 * are disabled by default: `apiFetch` (src/api/client.ts) already
 * distinguishes real validation/auth errors (4xx, never worth retrying)
 * from network failures (status 0, already auto-toasted there) — a
 * blanket retry-3-times-with-backoff on top would just delay the error
 * surfacing for the common case without fixing anything.
 */
import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: false,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: false,
    },
  },
});
