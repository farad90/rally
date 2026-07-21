# WIRING-PROGRESS.md — Stage 7.5 (wire mobile app to real backend)

Tracks phase-by-phase progress so this can resume cleanly across sessions.
See CLAUDE.md for the full brief and the plan approved at the start of this
stage. Update after every commit.

## Pre-flight

- Backend verified running locally: `docker compose up -d` (repo root)
  started `rally-app-postgres-1` + `rally-app-redis-1` cleanly.
- Read `BACKEND-DONE.md`, `BACKEND-PROGRESS.md`, `AUTH-DONE.md`,
  `FRONTEND-DONE.md` in full, plus `src/store/auth.ts`, `src/store/chat.ts`,
  and surveyed the full API surface (`api/src/**/*.controller.ts` + DTOs)
  and the frontend's competition/alerts/explore/auth/settings call sites.
- **Found before starting**: `chat.ts`'s `MessageKind`/`SetScore` already
  match BACKEND-DONE.md's documented real shapes
  (`schedule_proposal|score_submission|system`, `{you,opp}`) — no rename
  needed, contrary to what the brief implied might still be pending.
- **Found before starting**: the backend has no list/search endpoints
  (`GET /me/competitions`, `GET /communities` list — neither exists).
  Decided with the user: add a minimal, targeted set of new read endpoints
  to `api/` rather than scope the wired screens down to known-id-only.
  Documented in the plan; each addition gets its own doc update below.

## Deliverable 1 — API client foundation — DONE

- `src/api/client.ts` — `apiFetch<T>()` against `EXPO_PUBLIC_API_URL`,
  in-memory access token, `expo-secure-store`-backed refresh token
  (`rally.refreshToken`), single-flight refresh-on-401 with one retry,
  `registerAuthFailureHandler()` hook for auth.ts to wire itself in without
  a circular import.
- `src/api/types.ts` — hand-typed against the real controllers/DTOs (no
  `@nestjs/swagger` anywhere in `api/src`, confirmed by grep — hand-typing
  is the only option). Two date encodings noted in the file header: mapped
  responses use epoch-ms numbers, raw Prisma-row responses use ISO strings.
- `src/api/errors.ts` — `ApiError` distinguishing `status: 0` (network-
  level failure) from validation (`fieldErrors: string[]`) from a plain
  `HttpException` message, matching the two JSON shapes `main.ts`'s
  (filter-less) global `ValidationPipe` actually produces.
- `src/store/toast.ts` + `ui.tsx`'s new `Toast`/`ToastHost` — network
  errors auto-toast (i18n key stored, translated at render, never a frozen
  string); validation errors are left for callers to render inline via the
  existing `TextField.error` prop. `ToastHost` mounted once in
  `app/_layout.tsx`.
- `npx expo install expo-secure-store` — SDK-aligned install, config
  plugin auto-registered in `app.json`.
- `.env.example` (`EXPO_PUBLIC_API_URL`), `.env`/`.env.*.local` added to
  root `.gitignore` (was missing entirely). README gets a "Backend" setup
  section (docker compose → migrate/seed → start:dev → app `.env` → LAN-IP/
  tunnel guidance).

**Pre-existing bug fixed in passing**: root `tsconfig.json` had no
`exclude`, so `npm run typecheck` was sweeping up `api/test/*.e2e-spec.ts`
(Jest globals, untyped at the root level) — broken since Stage 7 Phase 4
added those files, nobody caught it because the backend's own quality gate
is `api/`'s separate `npm run build`. Added `"exclude": ["node_modules",
"api/**"]`. Not a Stage 7.5 deviation from any contract, just a latent gate
gap fixed so `npm run typecheck` is meaningful again.

**Verification**: `npm run typecheck` clean, `npx expo-doctor` 18/18.
**Could not get a rendered browser screenshot** — reproduced the exact
same pre-existing sandbox limitation AUTH-DONE.md documented for Stage 6
(`web-font asset request never resolves, useFonts() never settles, app
sits on splash indefinitely`): Metro bundles cleanly (1044 modules, no
errors), `expo-doctor` passes, but the browser tab hangs and never paints.
Confirmed via the network tab exactly as AUTH-DONE.md's note describes.
Not something this stage introduced — verified by typecheck + doctor +
careful code review instead, same as Stage 6 did.

## Deliverable 2 — Auth wiring

Status: not started

## Deliverable 3 — Chat wiring

Status: not started

## Deliverable 4 — Competition Engine

Status: not started

### 4a — backend: GET /me/competitions, GET /me/challenges
### 4b — ladder.tsx restructuring + competition.tsx sections
### 4c — New competition flow + format gate
### 4d — Alerts real wiring

## Deliverable 5 — Community, Relationship, Follow

Status: not started

### 5a — backend: GET /communities list/search
### 5b — app/profile/[userId].tsx + Follow/Connect
### 5c — Community page + Explore Clubs wiring
### 5d — Coach training-request CTA

## Deliverable 6 — Final verification

Status: not started
