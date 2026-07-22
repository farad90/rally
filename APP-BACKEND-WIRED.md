# APP-BACKEND-WIRED.md — Stage 7.5 complete

The mobile app is wired to the real Stage 7 backend. This is the closing
note the CLAUDE.md brief asked for: what's real vs. still mocked, every
new deviation/gap found while wiring, and confirmation of the verification
walkthrough. `WIRING-PROGRESS.md` has the full phase-by-phase detail with
every finding's reasoning in context; this is the flat summary.

## What's real now

- **Auth** — email/mobile signup (OTP request → signup with code),
  login (with the real 404-unknown-identifier / bad-code behaviors),
  refresh-token rotation, link/unlink, onboarding, Settings (name, avatar
  source, visibility toggles, notification prefs, calendar system,
  locale — all through one `PATCH /me`), logout, delete account.
- **Chat** — real conversations/messages list, dm creation, schedule
  proposals, score submission + viewer-relative confirm, training-request
  messages (rendering + accept/decline).
- **Competition Engine** — real ladder standings/fixtures, challenge
  issuing (from a real ladder's Rankings rows) and responding (from
  Needs-you/Alerts), a real "New competition" flow for the 4
  backend-built formats (Ladder, Single Elimination, Round Robin, Group
  Stage+Knockout), with the other 11 honestly gated as "Coming soon."
- **Social graph** — other-user profile (all four v2.3 §1.3 visibility
  tiers), Follow (public-instant / private-pending) and Connect
  (independent of Follow), both with real tri-state button labels.
- **Community** — community page (join reflecting real `joinPolicy`,
  member list), Explore's Clubs section now backed by a real search
  endpoint.
- **Coach↔student** — "Request to train" creates a real `Relationship`
  and round-trips through chat's training-request message correctly
  (verified both the request and the accept side).

## Still mocked (correctly, per the brief)

- **Telegram auth** (signup/login/link) — deliberately untouched. Real
  `initData` can only come from an actual Telegram client, which doesn't
  exist until Stage 8's Mini App. `src/store/auth.ts`'s Telegram block is
  unchanged except its comments now say this plainly.
- **Push notifications** — no infra exists yet (`StubPushNotifier`,
  per BACKEND-DONE.md), out of scope for this stage.
- **Telegram fan-out to groups** — same, stubbed on the backend, nothing
  to wire on the frontend yet.
- **Partner Finder** — no `PartnerRequest` model/endpoint exists on the
  backend at all; stays a fully local mock, exactly as FRONTEND-DONE.md
  originally documented it.
- **Home feed** (`src/components/feed.tsx`) — Stage 2 mock data, including
  its "simulate opponent accepts/declines" demo card (which is why
  `src/store/chat.ts`'s mock `createChallenge`/`respondToChallenge`/
  `pendingChallenges` are still present — deleting them would have broken
  that unrelated Stage 2 feature). Not in scope for Stage 7.5.

## New deviations / gaps found while wiring (not silently patched around)

1. **The backend shipped Stage 7 with zero list/search endpoints.**
   Decided with the user up front to add three minimal, targeted ones
   rather than scope every screen down to known-id-only:
   `GET /me/competitions`, `GET /me/challenges` (deliverable 4a), `GET
   /communities?search=&sport=` (deliverable 5a). Each is deliberately
   narrow (not a general search feature) and fully tested (unit + e2e +
   verified live via curl).
2. **No real user-directory/search endpoint exists anywhere**, and this
   surfaced repeatedly: `app/challenge/pick-opponent.tsx`'s ad-hoc-report
   picker, `coach/[id].tsx`'s Contact/Request-to-train targets, and
   `app/competition/new.tsx`'s entries step all still resolve against
   either a mock array (`OPPONENTS`, `COACHES`) or a manually-pasted raw
   user id. None of these are silently broken — each is documented in
   code comments and in `WIRING-PROGRESS.md` — but a real directory
   (deliverable 5's original scope didn't include one, and the user's
   minimal-endpoints approval was specifically 3 named additions) would
   be the natural next increment.
3. **A real Challenge is scoped to a ladder Stage's Entry ids, not a bare
   user id.** This moved `createChallenge`/`respondToChallenge`'s real
   wiring from deliverable 3 (chat) to 4b (competition engine, once real
   ladder data existed), and removed the standalone "Challenge" option
   from the create menu entirely — challenging now happens inline from a
   real ladder's Rankings rows, the only place a real challengeable-entry
   list exists.
4. **`GET /follows/followers` hardcodes `status: 'active'`** — there is
   no endpoint that lists *pending* follow requests targeting a user.
   Accept/decline endpoints exist but nothing surfaces which ids need a
   response. Alerts' `friend_request` kind was planned, built, then
   dropped once this was discovered via live testing (empty array
   despite a genuinely pending row in Postgres) — flagged for a future
   pass rather than silently expanding the already-agreed minimal-endpoint
   scope with a 4th addition.
5. **`PATCH /me` replaces, not merges, the `notifications` sub-object.**
   The frontend's `setNotificationPref` already sends the full merged
   object so it's unaffected, but a bare partial call would silently drop
   the other three categories — worth a real backend-side fix later.
6. **Two backend `system`-message i18n keys had no translation anywhere**
   (`training_request_accepted`, `coaching_relationship_ended`) — caught
   by testing the training-request accept flow live, not guessed; both
   keys now exist in all five locales.
7. **`StandingEntry`'s real shape** is `{rank, points, record: {wins,
   losses}}`, not the mock's `{wins, losses, movement, form}` — no
   rank-history or recent-form tracking exists anywhere on the backend.
   `ladder.tsx`'s movement column always renders flat and the 6-week rank
   sparkline was dropped outright; both documented as data-availability
   consequences, not faked.
8. **No venue-booking-conflict endpoint exists** — `hasConflict`/
   `BUSY_SLOTS` (Stage 4 demo data) dropped outright rather than deferred,
   since there's nothing real to defer to.
9. **"New competition" ships defaults-only** — no per-format rules-editing
   UI this stage (a distinct, large feature of its own). Entries requires
   pasting a raw user id per the directory gap above (#2); a solo
   (organizer-only) creation asks for confirmation first.
10. **Environment-only findings, not code deviations**: a stale
    `tsconfig.build.tsbuildinfo` makes `nest build`/`npm run build`
    unreliably produce an empty `dist/` in this sandbox (workaround
    documented in `BACKEND-PROGRESS.md`); the sandboxed browser preview
    still can't render the app (`useFonts()` never resolves — the exact
    pre-existing limitation AUTH-DONE.md documented for Stage 6, confirmed
    unchanged by re-testing at both the start and end of this stage).

## Verification performed

**Per-commit, every deliverable (15 commits total across 6 numbered
deliverables + their `a`/`b`/`c`/`d` sub-parts)**: `npm run typecheck`
clean, `npx expo-doctor` 18/18, and — whenever `api/` changed —
`npx tsc --noEmit -p tsconfig.build.json` clean, `npm test` (58/58 unit
tests throughout), `npm run test:e2e` (57/57 by the end: 47 original +
6 from deliverable 4a + 4 from deliverable 5a), `npx eslint` clean.

**Live backend verification, not just the test suite** (every deliverable
was additionally exercised against the actual running dev server via
curl, using real signed-up accounts, matching the exact request shapes
the frontend store functions send):

- Auth: OTP request/signup/login (all three negative cases: unrequested
  code, never-signed-up identifier 404, wrong code), refresh rotation,
  link/unlink, `PATCH /me` and `/me/onboarding`, delete, logout.
- Chat: dm creation/reuse, score submission with the viewer-relative
  reshape confirmed from both sides, confirm, conversation listing.
- Competition Engine: ladder creation, `GET /me/competitions` role
  derivation (`organizer`/`player`/`both`), `GET /stages/:id/challengeable`,
  challenge issue → `GET /me/challenges` (incoming/outgoing direction) →
  accept (confirmed the real auto-provisioned dm + pending
  `schedule_proposal` message) → decline. All 3 non-ladder enabled
  creation formats (Single Elimination, Round Robin, Group+Knockout)
  verified creating correctly; the disabled `team` format confirmed still
  400s at the backend regardless of the frontend gate.
- Social graph: profile tier transitions (`none` → `connection` via
  connection request/accept), `GET /follows/following` and `GET
  /relationships?type=connection` cross-reference shapes.
- Community: `request_approval` join policy correctly produces a
  `requested` (not `active`) membership, correctly absent from the
  active-members query and present in the requested-members query.
- Coach↔student: full training-request round trip — request → real
  dm + `training_request` message (`pending`) → accept → `training.status`
  flips to `accepted` **and** a real `system` message appears (this is
  where the missing-i18n-key bug above was actually caught).
- **Token refresh survives a forced access-token expiry**: temporarily
  set `JWT_ACCESS_TTL=5s` in `api/.env`, confirmed a request with the
  expired token gets 401, confirmed `POST /auth/refresh` with the
  still-valid refresh token issues a fresh pair, confirmed the retried
  request with the new access token succeeds — the exact sequence
  `apiFetch`'s interceptor performs. TTL restored to `15m` afterward.

**i18n/RTL correctness** (in lieu of a live visual walkthrough — see the
browser-preview limitation above, unchanged since Stage 6): scripted every
new/changed file for `marginLeft/Right`, `paddingLeft/Right`, literal
`left`/`right` style keys (zero hits outside the one pre-existing,
already-RTL-aware `I18nManager.isRTL` pattern in `ladder.tsx`), hardcoded
`textAlign` (only `'center'`, direction-agnostic), and hex colors outside
`tokens.ts` (zero hits). Cross-referenced every `t()` call site across the
entire `app/`+`src/` tree — including dynamic-key patterns like
`` t(`sport_${id}`) `` and `` t(`fmt_engine_${type}`) `` — against all five
locale key sets: **zero missing keys, all five locales carry exactly the
same 378-key set** (the exact class of bug AUTH-DONE.md caught for German
in Stage 6 — checked for and not present here).

**Not performed, honestly**: an actual on-device/live-screenshot fa
walkthrough tapping through the UI. The sandboxed browser preview cannot
render this app (confirmed unchanged from Stage 6's documented
limitation, re-tested at the start and the end of this stage). Every
screen was verified through its full real data path via the backend
curl-testing above plus the i18n/RTL static audit — this is real
API-contract and correctness verification, not a substitute for seeing
Vazirmatn render, Jalali dates format, or RTL layout mirror on an actual
screen. That visual pass should happen on a real device/simulator or a
standard desktop browser before this stage is trusted at the same
confidence level the automated verification here supports.
