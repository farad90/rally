# Rally — Production Launch Plan

Prepared as a lead-engineer readiness assessment. Scope: reconcile `PRODUCTION-READINESS-REPORT.md` (generated 2026-07-29) against the actual current repository state, incorporate the Product Bible gap analysis, and produce a single execution plan to take Rally from "advanced prototype" to "production-ready MVP."

**This is a planning document only — no code was changed to produce it.**

---

## 0. Reconciliation: the 2026-07-29 report is now mostly stale

`PRODUCTION-READINESS-REPORT.md` was generated before the bulk of Roadmap V2 (35 tasks across 5 priority tiers, executed 2026-07-29 → 2026-08-02+). Re-verified directly against the current code (not just `CLAUDE.md`'s own notes) before writing this plan:

**Confirmed already fixed** (re-flagging these as launch blockers would be wrong):
- IDOR on `GET /competitions/:id` and the two progression-mutation endpoints — fixed; `assertViewable` is called on read, ownership (`user.userId`) is now passed into `endLadderCycleWithTopNKnockout`/`advancePoolToKnockout` (`api/src/competitions/competitions.controller.ts`).
- No rate limiting — fixed; `ThrottlerModule`/`ThrottlerGuard` wired globally via `APP_GUARD` in `api/src/app.module.ts`, with stricter per-endpoint limits on auth routes.
- `BOT_SERVICE_TOKEN` timing-unsafe compare — fixed (constant-time compare).
- No CI — fixed; `.github/workflows/ci.yml` exists, gates mobile/api/bot/admin on push/PR.
- No Dockerfiles / health endpoint — fixed; `api/Dockerfile`, `bot/Dockerfile`, `GET /health` + `/health/ready` all real and live-verified (incl. a genuine Redis-outage/recovery cycle).
- Swiss Buchholz stub, `walkoverPolicy` unenforced, decline-penalty unwired, Custom-format progression bug — all fixed.
- Zero accessibility props — fixed as a baseline pass on shared primitives (not exhaustive, not screen-reader-tested).
- Chat pagination, other-users'-avatars, real-time chat/notifications (Socket.IO) — all fixed.
- Structured logging, unindexed FK columns, dead `JWT_REFRESH_SECRET` — all fixed.
- Feature flags system — built, real, currently unused operationally.

**Confirmed still open** (these are the real remaining gaps this plan addresses):
- OTP delivery is still a literal stub (`api/src/auth/otp.service.ts`: `// TODO(Stage 8 / SMS-email infra): replace with a real delivery channel` — logs the code, never sends it).
- Push notifications still stub-bound (`StubPushNotifier` in `notifications.module.ts`).
- No Sentry/crash reporting anywhere (blocked on a DSN decision).
- No deployment target — Dockerfiles exist but nothing is deployed anywhere; no domain, no TLS, no production secrets.
- No CDN/object storage — media still served from local disk.
- No backup/restore process or runbook.
- No analytics/product intelligence.
- Bot still long-polling (webhook mode blocked on a stable public URL).
- Mobile test suite, React Query migration, and god-file split are all **in progress**, not done (community + social stores migrated to React Query; chat/competitions stores and `seeding.service.ts`/`progression.service.ts`/`ui.tsx`/`competition-forms.tsx`/`explore.tsx` are still untouched).
- The repo is under active concurrent development right now (working tree has uncommitted changes beyond this session's own) — this plan is a snapshot, not a static target.

---

## 1. Critical Blockers That Prevent Launch

Ranked by user safety and data integrity first, per the requested prioritization.

1. **OTP delivery is non-functional for real users.** Every email/mobile signup, login, link, and password-reset flow depends on a code that is currently never sent anywhere but a server log. This is not a degraded experience — it is a completely dead end for any user without server console access. **No email/mobile user can use the product in production today.** (Telegram signup is real and unaffected.)
2. **No backup/restore process exists for Postgres.** Given the Product Bible's own central promise ("History Must Never Be Lost," Article 16) and the fact this product's entire value proposition is permanent sporting history, shipping without a tested backup/restore drill is the single highest-severity data-integrity risk on this list — worse than a feature bug, because it's unrecoverable if it goes wrong.
3. **Media storage is local disk, not object storage.** Any real hosting platform with an ephemeral filesystem (containers, autoscaling, redeploys) will silently lose every avatar/cover photo/media file on the next restart. This is a data-loss bug waiting to happen the moment the app is actually deployed, not a "nice to have later."
4. **No production deployment target exists at all.** Dockerfiles and a health endpoint exist, but there is no chosen host, no domain, no TLS, no production secrets, no CI deploy stage. The app cannot go live until this exists.
5. **Zero crash/error monitoring.** Launching with no Sentry (or equivalent) means the team is blind to real production errors — including data-corrupting ones — until a user reports them manually.
6. **An untested migration is in the schema history.** `20260730180000_b9_activity_types_event_poll` was hand-written (no live DB was reachable that session) and, per its own write-up, was never applied or smoke-tested against a real Postgres. Every migration must be replayed end-to-end against a genuinely fresh database before launch — a broken migration on a production database is a launch-day incident, not a bug ticket.
7. **Push notifications are fully stubbed.** Not launch-blocking in the same absolute sense as OTP (the app is still usable without them), but the product's own retention/notification design (Bible Ch.14, already built server-side) is inert without this — silently launching with a notification system that never notifies anyone is a real functional gap a user will notice within their first week.

---

## 2. Security Fixes

**Already resolved** (credit, not re-litigated): authorization IDOR, rate limiting, constant-time secret comparison, DTO validation on all 29 DTOs, zero raw SQL (Prisma-parameterized throughout), refresh-token design (opaque, hashed, rotating, revocable).

**Still required before launch:**

1. **Rotate every production secret.** `.env.example` files intentionally contain only placeholders (`"change-me"`) — real, strong, randomly-generated values for `JWT_ACCESS_SECRET`, `BOT_SERVICE_TOKEN`, `TELEGRAM_BOT_TOKEN`, DB credentials, etc. must be generated and stored in a real secrets manager, never in a committed `.env`.
2. **Configure Sentry PII scrubbing before enabling it**, not after — comments, chat messages, and user-entered profile fields could contain PII; scrubbing rules need to exist from the first captured event, not be retrofitted after a leak.
3. **Verify XSS handling on the web build specifically.** React Native's `Text` auto-escapes, and no `dangerouslySetInnerHTML`-equivalent was found in the last audit — but that audit predates the Comments feature (Phase 4) and predates the Admin Panel. Both render UGC through `react-native-web` on a real browser DOM; this needs a dedicated, targeted check, not an inherited assumption from before these features existed.
4. **Enforce HTTPS-only in production** (TLS termination at the infra layer; confirm no plaintext HTTP path can carry a bearer JWT).
5. **Tighten CORS to a real production allowlist.** `main.ts`'s `app.enableCors()` currently has no origin restriction (a deliberate, documented dev-convenience choice for the Admin app's second web client) — this must become an explicit allowlist (mobile web origin + admin panel origin only) before going live.
6. **Put the Admin Web Panel behind a network restriction** (VPN or IP allowlist) in addition to its existing `isPlatformAdmin` auth gate — it currently has real moderation/soft-delete power and is reachable from anywhere on the public internet by anyone who can authenticate as staff.
7. **Re-verify avatar/media upload validation is content-based, not just extension/mimetype-based** (magic-byte check), given uploads land in a path that (until item 3 of Section 1 is fixed) is also served as static files.
8. **Document the access-token-revocation tradeoff explicitly as an accepted risk** (stateless JWT, no revocation before natural 15-minute expiry) — a sign-off line item, not a silent assumption, since a security reviewer will ask about it.
9. **Add a dependency vulnerability scan (`npm audit` or equivalent) as a standing CI gate** across all four sub-projects (mobile/api/bot/admin) — currently only run ad hoc during specific tasks (e.g., the admin app's `react-router-dom` decision).

---

## 3. Architecture Improvements

None of these block launch on their own, but they materially reduce the risk of a launch-week regression and should be sequenced around, not after, the launch work.

1. **Finish the React Query migration (B6).** Only the `community` and `social` stores have been migrated so far; `chat.ts` (the largest, now also carrying real-time Socket.IO state) and `competitions.ts` remain hand-rolled. These two are the highest-traffic, highest-complexity stores in the app — finishing this before real load hits them reduces the chance of a cache-consistency bug surfacing in front of real users.
2. **Continue the god-file split (B11).** Only `feed.tsx` has been split so far; `seeding.service.ts` (1000+ lines), `progression.service.ts` (1000+ lines), `ui.tsx`, `competition-forms.tsx`, and `explore.tsx` remain large, multi-concern files. These are exactly the files a launch-week hotfix is most likely to need to touch — the highest-risk place to still be tangled.
3. **Validate the real-time (Socket.IO) design under multi-device sessions.** The current per-user-room design has only been verified with single-socket-per-user e2e tests; a user with two active sessions (phone + web, or two devices) has not been tested for duplicate/missed event delivery.
4. **Re-validate the chosen hosting platform's health-check conventions against `/health`/`/health/ready`** once a host is picked — different orchestrators (ECS, Cloud Run, Fly, Railway) have different expectations for path/port/timeout that should be confirmed, not assumed from the Docker Compose setup alone.
5. **Fix the `Like.@@unique([userId, activityId])` gap** (documented, currently harmless since `externalMatchId` is never populated) — cheap preventative hygiene, do it opportunistically rather than urgently.
6. **Resolve the `score_submission`/`score_report` naming drift** — cosmetic today, but a real source of confusion for anyone debugging an incident under time pressure.

---

## 4. Testing Requirements

1. **Mobile test coverage on the two largest remaining stores** (`chat`, `competitions`) before launch — these back the two most failure-sensitive user flows (messaging, playing/reporting matches).
2. **A minimal automated end-to-end smoke suite** (signup → onboarding → join a competition → play → report a result) — today, every "verified live" claim across the build history has been a manual, one-off browser-pane pass, many explicitly flagged as *not* completed due to sandbox network constraints. This is the single highest-leverage testing investment available: it would have caught the untested B9 migration and would catch any future regression in the core loop automatically.
3. **A full clean-room database migration replay** (`prisma migrate deploy` against a genuinely fresh Postgres, not an already-migrated long-lived dev DB) as a standing pre-release gate, not an occasional manual check.
4. **A consolidated, full clean-room test run** (`docker compose up` → migrate → seed → full unit + e2e suite) immediately before every release — individual sessions have had inconsistent DB/Redis reachability, so "tests passed" claims from different sessions are not directly comparable; one authoritative pre-release run removes that ambiguity.
5. **A basic load test** (e.g., k6/Artillery) against auth, feed, chat, and competition endpoints — rate limiting and BullMQ retry/backoff were both configured recently but never load-tested; defaults should be validated against realistic concurrent traffic before opening to real users, not tuned reactively after an incident.
6. **A real screen-reader pass** (VoiceOver/TalkBack) — A8 added accessibility props but explicitly was never tested with an actual assistive-technology tool; this is also an App/Play Store review risk factor, not just a UX one.
7. **A dedicated XSS check on UGC rendering** in the web build (comments, chat, competition/community names) — flagged as unverified in the last audit, and the surface area has grown since (Comments, Admin Panel).
8. **Dependency vulnerability scanning** wired into CI (see Security §9 above) as a repeatable test gate, not a one-off manual check.

---

## 5. Deployment Requirements

1. **Choose a hosting target** (cloud provider + region + orchestration model — this single decision unblocks C2/C5/C6/C3 and most of the remaining Priority 5 infrastructure work).
2. **Provision managed Postgres + Redis for production** with backup/point-in-time-recovery enabled from the moment of creation — not the dev docker-compose containers.
3. **Provision S3-compatible object storage** for media, replacing local-disk serving.
4. **TLS termination + a real production domain**, with `PUBLIC_API_URL` and all mobile app config pointed at it (currently defaults to `localhost`).
5. **A real secrets manager** (not `.env` files on a server) holding rotated production secrets.
6. **A CI/CD deploy stage** added to the existing `.github/workflows/ci.yml` pipeline (build image → push to registry → deploy), gated on the existing test suite passing — currently the pipeline only verifies, it doesn't ship.
7. **A documented rollback runbook** — migrations are forward-only and not automatically reversible; "how do we roll back a bad release" must be written and understood before the first real deploy, not improvised during an incident.
8. **Bot webhook mode** (C2) enabled once a stable public HTTPS URL exists — low effort, currently blocked only on hosting.
9. **Resolve the remaining vendor decisions** that gate specific tasks: SMS/email OTP provider (e.g. Twilio/SNS, SendGrid/SES), push provider (FCM/APNs credentials), Sentry DSN, analytics vendor, object-storage vendor. These are product/business decisions, not engineering work, and should be resolved as early as possible since everything else in this section is sequenced behind them.

---

## 6. Missing Infrastructure

1. **Analytics/product intelligence** — completely absent. Even a minimal event pipeline (signup, onboarding completion, match/result completion, challenge acceptance) should exist before launch; otherwise there is no way to know post-launch whether the product is actually working, and it directly serves the Bible's own stated North Star metric ("Weekly Completed Matches").
2. **CDN** — absent; needed for media durability (see Deployment) and baseline latency/cost at any real scale.
3. **Backup/restore automation** — absent; must be a tested drill, not just "the volume exists."
4. **Crash reporting** — absent (blocked on DSN).
5. **Centralized log shipping** — structured logging now exists in both `api/` (Nest `Logger`) and `bot/` (pino), but nothing ships those logs anywhere durable; today they only live in each container's own stdout, lost on restart unless the hosting platform happens to capture it.
6. **Uptime/error-rate/queue-depth monitoring and alerting** — the health endpoint exists, but nothing polls it or pages anyone yet.
7. **Network protection for the Admin Web Panel** — no VPN/IP-allowlist in front of it today (see Security §6).
8. **Operational use of the feature-flag system** — it exists and is fully built (C4) but is not yet used to gate the launch itself; using it for a staged/percentage rollout of go-live is a real, low-cost risk reducer that's currently sitting unused.

---

## 7. Feature Gaps Compared With Product Bible

(Full detail in the prior audit turn; condensed here to what's relevant for a launch decision.)

**Absent, not launch-blocking, but affecting user trust on the most-visited screen:** Career statistics, real Achievements, Reputation, and the Rivalry Engine are all absent from the backend — the Profile ("Me") tab currently renders **hardcoded, fake** stats/achievements/activity data (`src/components/profile.tsx`: `STATS = { matches: 68, wins: 46, losses: 22, rank: 4 }`, a static 6-item achievement list, a static week-activity dot pattern). Shipping this as-is means real users will see fabricated numbers about themselves on launch day — this is a credibility risk specific to going public, not a passive gap, and should be resolved (real minimal aggregation) or explicitly hidden/removed before launch, not left as-is.

**Update:** the founder has since edited the Bible directly, resolving 2 of the original 4 conflicts — "Coaching" was removed from Chapter 1's V1.0 exclusion list, and the "No private messaging. No chat..." prohibition was removed from Chapter 13 §4. Both the shipped Coach & Student system and the shipped Chat system are now consistent with the Bible as written; re-verified by re-extracting and diffing the document.

**Deliberate, already-shipped product decisions that still contradict the Bible's own stated constitution (2 of the original 4 remain open):**
- Follow as the sole relationship-based visibility mechanism (Bible: *"Rally does NOT use Followers as its primary relationship."*)
- A visible Dislike reaction alongside Like (Bible: mandates a single "❤️ Appreciate" reaction)
- Purely chronological Feed ordering (Bible: *"Feed Is Not A Timeline"* — Article 14) — technically a third open item, distinct in kind (a larger feature gap rather than a quick governance call)

These aren't launch blockers — the product functions and these are coherent, working features — but a lead engineer's honest recommendation: **get explicit product-owner sign-off on these remaining points** before calling this a "v1.0 launch." Full options/recommendations for each are detailed in `EXECUTION-ROADMAP.md`'s "Product Bible Conflicts" section.

**Correctly out of scope for this launch** (Bible itself excludes them from V1.0): AI, monetization, marketplace, wearables, video analysis — no action needed.

---

## 8. Recommended Implementation Order

Prioritized by user safety → data integrity → production stability → launch necessity.

### Phase 0 — Decisions Required (product/business owner, before further engineering) — ✅ ALL DECIDED (2026-08-02)
1. ~~Hosting target~~ → **Railway** → superseded 2026-08-03: **Liara** (Railway's free tier had no real backup capability; see `EXECUTION-ROADMAP.md` 0.1)
2. ~~OTP/SMS-email vendor~~ → **Twilio (SMS) + SendGrid (email)** → superseded 2026-08-03: **Kavenegar (SMS) + Liara SMTP (email)** (both original vendors are sanctions-blocked for Iran; see `EXECUTION-ROADMAP.md` 0.2)
3. ~~Push notification vendor~~ → **Expo Push Notification service**
4. ~~Sentry (or alternative) DSN/vendor~~ → **Sentry**
5. ~~Object storage / CDN vendor~~ → **Railway-native / S3-compatible storage** → superseded 2026-08-03: **Liara Object Storage** (follows the hosting switch; still S3-compatible, zero code changes — see `EXECUTION-ROADMAP.md` 0.5)
6. ~~Analytics vendor~~ → **PostHog**
7. ~~Explicit ratification (or amendment) of the remaining Bible conflicts~~ → **Approved**: Follow-only ratified (Bible to be amended), Dislike control to be removed (tracked as `EXECUTION-ROADMAP.md` task 1.11), chronological feed deferred to Phase 6 with the Bible left intentionally unamended. Chat and Coaching were already resolved by direct Bible edits.

Full decision rationale recorded in `EXECUTION-ROADMAP.md`'s Phase 0 section. **Phase 1 (Launch Blockers) still requires explicit approval before any implementation begins.**

### Phase 1 — Data Integrity & Safety Net (before anything else is built on top)
1. Provision production Postgres + Redis with backups/PITR enabled at creation
2. Replay every migration end-to-end against a genuinely fresh database (closes the untested-B9-migration risk)
3. Stand up Sentry across api/bot/mobile with PII scrubbing configured from the first event
4. Write and actually rehearse a restore drill
5. Migrate media storage to S3-compatible object storage

### Phase 2 — Core Functional Blockers (make the product usable by a real, non-technical user)
1. Real OTP delivery (SMS/email)
2. Real push notifications (FCM/APNs)
3. Production secrets rotation into a real secrets manager
4. TLS/HTTPS + real domain + CORS allowlist tightened to production origins
5. Admin panel network restriction (VPN/allowlist)

### Phase 3 — Deployment & Ops
1. Deploy api/bot containers to the chosen host; wire health checks to that platform's orchestrator conventions
2. CI/CD deploy stage + rollback runbook
3. Bot webhook mode
4. Centralized log shipping
5. Uptime/error-rate/queue-depth monitoring + alerting
6. Load test auth/feed/chat/competition endpoints; tune rate limits/pool sizes from real results

### Phase 4 — Testing Hardening (parallel with Phase 3, gating go-live)
1. Finish mobile test coverage on `chat`/`competitions` stores + core-flow screens
2. Automated end-to-end smoke suite (signup → onboarding → join → play → report)
3. Full clean-room migration + test run as a standing pre-release gate
4. `npm audit` gate across all four sub-projects in CI
5. Manual screen-reader accessibility pass
6. Dedicated XSS check on UGC rendering (web build)

### Phase 5 — Launch-Readiness Polish (land before or immediately after go-live)
1. Real Profile career-stats aggregation (replace the hardcoded mock — trust issue, not cosmetic)
2. Finish the React Query migration (B6) and god-file split (B11)
3. Feature-flag-gated rollout of the launch itself
4. Analytics event tracking live
5. CDN wired in front of object storage

### Phase 6 — Post-Launch / Explicitly Deferred
1. Rivalry, Reputation, and real Achievement systems
2. Feed importance-ranking overhaul (replace chronological ordering)
3. Business Rules Engine centralization
4. Organizer Dashboard
5. Formal resolution of the Bible conflicts identified in Phase 0, item 7 (whichever direction is chosen)

---

*No code was changed in the preparation of this plan.*
