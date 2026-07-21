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

## Deliverable 2 — Auth wiring — DONE

- `src/store/auth.ts` rewritten: `requestOtp`/`signupEmail`/`signupMobile`/
  `login`/`logout`/`resetPassword`/`deleteAccount`/`linkAuthMethod`/
  `unlinkAuthMethod`/`completeOnboarding` all call the real backend now;
  every profile-setting setter (`updateName`, `updateAvatar`,
  `setProfileVisibility`, `setCoachVisibility`, `setChallengePolicy`,
  `setNotificationPref`, `setCalendarSystemPref`, `setUserLocale`) funnels
  through one `patchMe()` helper → `PATCH /me`. Deleted `initialsFor`/
  `toneFor` (server now computes and returns them — confirmed
  field-for-field byte match against `SessionUserDto`).
- **Judgment call, flagged rather than silently resolved**: the plan said
  "delete `accountBook`/`knownIdentifiers`", but Telegram signup/login/link
  stay fully mocked per this deliverable's own scope, and AUTH-DONE.md's
  documented Telegram behavior ("a second 'Continue with Telegram' always
  finds the same demo account") genuinely needs *some* local identity
  cache to hold. Kept `accountBook`/`knownIdentifiers`, but re-scoped them
  to Telegram-mock use only — nothing in the real (email/mobile/link) path
  reads or writes them anymore. Documented in the file's own header
  comment, not just here.
- **Real bug caught and fixed before it shipped**: a mock-Telegram session
  has no real access token (nothing was ever sent to `/auth/*`). Without a
  fix, any Settings edit (name, avatar, visibility, notifications,
  calendar, locale) or onboarding-completion by a Telegram-mock user would
  hit a JWT-guarded endpoint with no token, 401, and trip the interceptor's
  refresh-then-force-logout path — silently logging the user out just for
  editing their name. Fixed two ways: (1) `apiFetch` now only takes the
  refresh-and-logout branch on a 401 if a token was actually attached to
  the *specific request* that got the 401 (captured before the fetch, not
  re-read after) — a request that never carried a token had no session to
  expire; (2) `patchMe`/`completeOnboarding` check `getAccessToken()` and
  apply the patch locally (matching Stage 6's original mock behavior)
  instead of calling `/me` at all when there's no token. **Known remaining
  gap, deliberately not built around**: a Telegram-mock user attempting to
  *link* a real email/mobile method, or delete their (nonexistent
  server-side) account, will hit a clean 401/network-style failure rather
  than succeeding — there is no real backend account to attach a method to
  or delete. This is inherent to "Telegram stays mocked while everything
  else is real," same tension AUTH-DONE.md/BACKEND-DONE.md already
  flagged; Stage 8 resolves it for real once Telegram auth is real.
- `app/otp.tsx`'s `mode==='signup'` still doesn't call `/auth/signup` — it
  carries `{code, identifier, method}` forward to `profile-setup.tsx` →
  `terms.tsx`, which makes the real call once name+password are collected
  (no separate "verify code" endpoint exists). A bad/expired code now
  surfaces as an inline error at the "Create account" step. Login/link
  modes call the real endpoint directly from `otp.tsx`; a `404` (no
  account) shows the new "No account found — sign up instead?" copy with a
  link back to signup, per BACKEND-DONE.md's documented login-vs-mock
  deviation.
- New i18n keys this deliverable (`auth_code_error`, `otp_no_account_message`,
  `otp_no_account_cta`), all five locales, same commit.

**Verified against the real local backend via curl** (not just typecheck —
the full request/response cycle): `POST /auth/otp/request` → real code
logged by `OtpService` → `POST /auth/signup` → `GET /me` → `POST
/auth/login` with an unrequested-OTP identifier (401 "no active code") →
`POST /auth/otp/request` + `POST /auth/login` with a never-signed-up
identifier (**404**, confirms the `otp.tsx` no-account branch fires on the
right status) → `POST /auth/login` with a wrong code (401 "Incorrect
code", confirms it lands in the generic `auth_code_error` branch, not
`notFound`) → `POST /auth/refresh` (rotates both tokens, matches
`TokenPair`) → `PATCH /me` → `PATCH /me/onboarding` → `POST /auth/link`
(mobile) → `DELETE /auth/methods/mobile` → `DELETE /me` → `POST
/auth/logout`. Every response shape matched `src/api/types.ts` exactly.

**Backend behavior discovered during this verification** (documented, not
silently coded around): `PATCH /me` does **not** deep-merge the
`notifications` sub-object — sending `{"notifications":{"messages":false}}`
directly replaces the whole object, dropping the other three categories.
`setNotificationPref` already sidesteps this correctly by sending the full
merged `notifications` object (existing values + the one changed key), not
a bare single-key patch — verified via curl that the merged-object pattern
round-trips correctly. Anyone calling `PATCH /me` with a truly partial
`notifications` object directly (bypassing the store) would lose data —
worth a real backend-side fix in a future pass (this stage doesn't touch
`api/`'s existing endpoints, only adds new ones per deliverables 4a/5a).

**Environment quirk found while starting the backend for this
verification** (not a Stage 7.5 code issue — confirmed reproducible on
unmodified `api/` code, same category as the already-documented Docker
pull slowness / browser font-block): in this sandbox, `npm run build`
(`nest build`, with `deleteOutDir: true`) reliably produces an **empty
`dist/`** — no error, no output. Root cause: a stale/mismatched
`tsconfig.build.tsbuildinfo` incremental-build cache convinces a
subsequent plain `tsc` invocation that output is already up to date, even
right after `nest build` deletes `dist/`. Workaround used for this
session's manual verification: `rm tsconfig.build.tsbuildinfo && npx tsc
-p tsconfig.build.json && node dist/main.js` — reliably produces a working
`dist/main.js`. `npm run start:dev` (the documented normal dev command)
was not confirmed working in this sandbox; anyone hitting an empty
`dist/`/`MODULE_NOT_FOUND: dist/main` locally should try this workaround
before assuming their own change broke the build.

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
