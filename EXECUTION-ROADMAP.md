# Rally — Execution Roadmap (Phase 0 & Phase 1)

Converts [`PRODUCTION-LAUNCH-PLAN.md`](PRODUCTION-LAUNCH-PLAN.md) into task-level execution detail for the two phases that gate a real beta launch. Later phases (Deployment/Ops polish, Testing Hardening beyond the blockers below, Post-Launch items) remain as scoped in the Launch Plan and are not re-detailed here until Phase 0/1 are approved and executed.

**Status: Phase 0 decisions are now made (recorded below). Phase 1 remains awaiting explicit approval — no code has been modified. Do not begin implementation until Phase 1 tasks are explicitly approved, task by task or as a whole, by the founder.**

---

## Phase 0 — Product Decisions Requiring Founder Approval

**✅ All 7 decisions made (2026-08-02).** Nothing in Phase 1 can fully complete without these; each decision below now records the actual choice, unblocking the corresponding Phase 1 task(s) to proceed once Phase 1 itself is approved.

### 0.1 — Choose Hosting Target & Deployment Model — ✅ DECIDED: Railway → ⚠️ SUPERSEDED: Liara

- **Original decision (2026-08-02):** Railway. Container-native, matches the existing `api/Dockerfile`/`bot/Dockerfile` as-is, managed Postgres + Redis add-ons, simple secrets UI — a good fit for a beta given the bot needs a real always-on process for Puppeteer/Chromium and BullMQ workers, not serverless functions.
- **Superseding decision (2026-08-03):** switched to **Liara** (an Iranian PaaS) after the founder confirmed Railway's free tier gave no real backup capability, and asked whether an Iran-based alternative existed — Liara's managed Postgres/Redis include automatic daily backups by default, plus it keeps every vendor in this stack (hosting, SMS, email) coherent with the same sanctions-driven constraint that already forced the OTP vendor switch (0.2, below). Container-native reasoning is unchanged — Liara's App Platform deploys the exact same Dockerfiles unmodified (`api/liara.json`/`bot/liara.json` declare the Docker-platform config, no Dockerfile changes needed).
- **Why it matters:** Every deployment task in Phase 1 (secrets, TLS/domain, backup provisioning, the CI deploy stage) is sequenced behind this. Without it, deployment tooling is being built against an unknown target.
- **Files/modules affected:** `api/Dockerfile`, `bot/Dockerfile` (unchanged by the switch), `api/liara.json`/`bot/liara.json` (new), `.github/workflows/ci.yml`'s `deploy` job (reworked for `liara deploy`), `RUNBOOK.md` (rewritten for Liara).
- **Dependencies:** None — first decision on the critical path.
- **Estimated complexity:** Decision only (S). Downstream provisioning work is M–L depending on the choice.
- **Acceptance criteria:** A Liara account + two apps (`api`, `bot`) created with billing configured.
- **Test requirements:** N/A at decision stage. Once chosen, "deploy a hello-world container to it" becomes the acceptance test for task 1.10.

### 0.2 — OTP / SMS-Email Delivery Vendor — ✅ DECIDED: Twilio (SMS) + SendGrid (email) → ⚠️ SUPERSEDED: Kavenegar (SMS) + Liara SMTP (email) → ⚠️ RE-SCOPED (2026-08-04): mobile deferred to v2, Gmail SMTP for email

- **Original decision (2026-08-02):** Twilio for SMS, SendGrid for email — the most common, best-documented pairing, fastest to integrate against the existing `OtpService` stub.
- **First superseding decision (2026-08-03):** discovered mid-implementation that both are sanctions-blocked for Iranian numbers/developers (Twilio stopped all SMS delivery to Iran in March 2025; SendGrid, Twilio-owned, is blocked the same way) — a genuine functional blocker for the actual target audience, not a preference change. Switched to **Kavenegar** (an Iranian SMS gateway, via its template-based `verify/lookup` OTP endpoint) and **Liara's SMTP email service** (via `nodemailer`) — see `api/src/auth/sms.provider.ts`/`email.provider.ts`.
- **Second re-scoping (2026-08-04), during the actual deploy walkthrough:** the founder decided to **defer mobile (SMS) signup/login to v2 entirely**, rather than provision Kavenegar right now — a real launch-scoping decision, not just an infra shortcut: the "Mobile" button was removed from the signup/login/forgot-password screens (`src/components/auth.tsx`, `app/(auth)/forgot-password.tsx`, `app/settings/account.tsx`) so v1 never offers a method with no vendor behind it (shipping it un-configured would silently no-op — `SmsProvider` logs and returns rather than throwing when unconfigured, correct for local dev, wrong to expose live). `KavenegarSmsProvider` itself is untouched and still fully implemented/tested — re-enabling mobile in v2 is just restoring the button, not new engineering. Separately, to avoid needing a purchased domain just to unblock email OTP, the founder chose **Gmail SMTP** (`smtp.gmail.com`, an App Password) over Liara's own SMTP product for this launch — `SmtpEmailProvider` is generic SMTP, so this was a config choice, not a code change; the "Liara SMTP" decision from 2026-08-03 was never wrong, just not the one actually used for launch.
- **Why it matters:** Blocks the single most severe launch blocker (task 1.1) — no engineering work can complete without a vendor account to integrate against.
- **Files/modules affected:** `api/src/auth/otp.service.ts`, `sms.provider.ts`, `email.provider.ts`, `api/src/config/env.validation.ts`/`.env.example` (`KAVENEGAR_*`/`SMTP_*` vars), `src/components/auth.tsx`, `app/(auth)/forgot-password.tsx`, `app/settings/account.tsx` (mobile button removal).
- **Dependencies:** None.
- **Estimated complexity:** Decision + account setup (S).
- **Acceptance criteria:** Email vendor chosen and credentialed (Gmail SMTP App Password); mobile explicitly out of v1 scope, verified live in-browser that no screen offers it.
- **Test requirements:** N/A at decision stage; resolved by a real sent message during task 1.1.

### 0.3 — Push Notification Vendor — ✅ DECIDED: Expo Push Notification service

- **Decision:** Expo's own push service, not raw FCM/APNs directly. Since the app is already built on Expo, this wraps FCM+APNs behind one simple API with no native certificate management to maintain — the lowest-friction choice for an Expo app.
- **Why it matters:** Blocks real push delivery (task 1.2). The notification pipeline is already real and correctly wired for Telegram; mobile push is the one channel still inert.
- **Files/modules affected:** `api/src/notifications/push-notifier.ts` (currently `StubPushNotifier`), `notifications.module.ts` (DI binding).
- **Dependencies:** None — can run in parallel with 0.2.
- **Estimated complexity:** S. Expo manages the underlying FCM/APNs credentials — for iOS specifically, an Apple Developer account is still needed for EAS Build/credentials if not already set up; start that account setup early since Apple's provisioning can take days.
- **Acceptance criteria:** An Expo push access token/project is configured (`expo-server-sdk` on the backend); if iOS is in scope for beta, an Apple Developer account exists and EAS push credentials are generated.
- **Test requirements:** N/A at decision stage; resolved by a real on-device push during task 1.2.

### 0.4 — Crash Reporting / Error Monitoring Vendor — ✅ DECIDED: Sentry

- **Decision:** Sentry — strong React Native + NestJS SDK support, generous free tier for beta-scale traffic, real PII-scrubbing controls.
- **Why it matters:** Zero visibility into production errors today; blocks task 1.6.
- **Files/modules affected:** New instrumentation points once chosen — `api/src/main.ts`, `bot/src/index.ts`, mobile `app/_layout.tsx` (none currently reference Sentry or an equivalent).
- **Dependencies:** None.
- **Estimated complexity:** S.
- **Acceptance criteria:** A Sentry project exists with a DSN; a PII-scrubbing policy is agreed in writing (which fields — comment/chat content, phone numbers, emails — must never reach the vendor).
- **Test requirements:** N/A at decision stage; resolved by task 1.6's verification.

### 0.5 — Object Storage / CDN Vendor — ✅ DECIDED: Railway-native / S3-compatible storage → ⚠️ SUPERSEDED: Liara Object Storage

- **Original decision (2026-08-02):** Railway's own volume/S3-compatible object storage add-on — matches the Railway hosting choice (0.1), simplest to wire up with one platform, one bill, one set of credentials to manage rather than adding a separate cloud storage vendor.
- **Superseding decision (2026-08-03):** follows 0.1's hosting switch to Liara — Liara's own Object Storage product is itself S3-compatible, so `api/src/media/object-storage.service.ts`'s generic S3 client needed zero code changes, only different `OBJECT_STORAGE_*` credential values (see `RUNBOOK.md` §3).
- **Why it matters:** Blocks moving media off local disk (task 1.5) — `api/src/media/multer.config.ts` currently uses `diskStorage`, a real data-loss risk on any ephemeral-filesystem host.
- **Files/modules affected:** `api/src/media/multer.config.ts`, `media.controller.ts`, `main.ts`'s `useStaticAssets` (serves `/uploads/` today).
- **Dependencies:** Sequenced alongside 0.1 (now Liara) — resolved.
- **Estimated complexity:** S.
- **Acceptance criteria:** A bucket/container exists with credentials available to the API.
- **Test requirements:** N/A at decision stage; resolved by task 1.5's upload/fetch round-trip test.

### 0.6 — Analytics Vendor — ✅ DECIDED: PostHog

- **Decision:** PostHog — generous free tier, self-hostable later if wanted, a straightforward event API that fits the existing single-Activity-emission-point pattern already in the backend.
- **Why it matters:** No way to know post-launch whether the product is working; ties to the Bible's own North Star metric ("Weekly Completed Matches"). Lowest urgency of the Phase 0 decisions — can trail slightly behind the others without blocking launch itself.
- **Files/modules affected:** New instrumentation, most naturally at `api/src/activity/activity.service.ts` (the existing single event-emission point) plus key mobile screens.
- **Dependencies:** None.
- **Estimated complexity:** S.
- **Acceptance criteria:** A PostHog project exists (cloud or self-hosted) with an API key available.
- **Test requirements:** N/A at decision stage; resolved by a test event round-trip once integrated (Phase 5 of the Launch Plan, not blocking Phase 1).

### 0.7 — Ratify or Amend the Remaining Product Bible Conflicts — ✅ DECIDED (2026-08-02)

- **Decision:** The founder approved the recommended resolution for all 3 remaining conflicts:
  1. **Follow-as-primary-relationship** — keep as shipped (Phase 5); amend the Bible to reflect it as the intentional design (already effectively true — this was a deliberate, informed founder decision at the time it was built).
  2. **Dual Like/Dislike reactions** — remove the Dislike control from `ActionBar` (`src/components/ui.tsx`) to match the Bible's single-reaction rule. **This is a Phase 1/implementation task, not yet executed** — tracked as a small addition to the launch-blocker list (see note in Phase 1 below) since it requires an actual code change, unlike the other two conflicts which are pure documentation/amendment.
  3. **Chronological feed** — defer the full importance-ranking engine to post-launch (Phase 6 of the Launch Plan); leave the Bible **unamended** on this point so it stays visible as a tracked, intentionally-deferred gap rather than being quietly reclassified as permanent.
- **Combined with the 2 conflicts already resolved by direct Bible edits earlier this session** (Coaching, Chat — see note above), **all 4 original Product Bible Conflicts now have a recorded resolution.**
- **Why it matters:** Closes the governance gap of shipping a "v1.0" that silently contradicts its own constitution.
- **Files/modules affected:** `CLAUDE.md` (record the decisions), Product Bible (amend for #1; leave #3 unamended by design); `src/components/ui.tsx` (`ActionBar`'s Dislike control — small removal, execution pending Phase 1 approval, not done yet).
- **Dependencies:** None.
- **Estimated complexity:** Decision: done (S). The one follow-on code change (Dislike removal) is trivial (S) once Phase 1 is approved.
- **Acceptance criteria:** Met — each of the 3 remaining conflicts has an explicit, recorded decision.
- **Test requirements:** N/A for the decision itself; the Dislike removal (once implemented) needs a quick UI/typecheck pass, no new backend test since nothing was ever persisted server-side.

---

## Phase 1 — Launch Blockers

Ordered by user safety → data integrity → production stability → launch necessity, per the Launch Plan's stated priority lens.

**Execution status (2026-08-02/03):**

| # | Task | Status |
|---|---|---|
| 1.1 | Real OTP delivery | ✅ Code done, tested — email via generic SMTP (Gmail for launch, see 0.2), mobile (Kavenegar) deferred to v2 and its UI entry points removed (verified live, zero console errors) — needs a Gmail App Password (see `RUNBOOK.md` §1/§4) to activate live email delivery |
| 1.2 | Real push notifications | ✅ Code done, tested (direct Expo push API — switched away from `expo-server-sdk` after discovering it's ESM-only and would have crashed the API at runtime, caught via a real build) — needs `eas init` (see `RUNBOOK.md` §5) to activate live delivery |
| 1.3 | Production Postgres+Redis + backups | 🔶 Runbook rewritten for Liara (`RUNBOOK.md` §2, switched from Railway per 0.1 — Liara's managed Postgres/Redis include automatic daily backups by default) — actual provisioning needs Liara account access this session doesn't have |
| 1.4 | Replay migrations against fresh DB | ✅ Done — all 17 migrations (including the previously-untested B9 one) applied clean to a genuinely fresh database; full e2e suite (120/120) passed against it |
| 1.5 | Migrate media to object storage | ✅ Code done, tested (S3-compatible adapter with local-disk fallback — Liara Object Storage per 0.5) — needs a real bucket (see `RUNBOOK.md` §3) to activate |
| 1.6 | Crash reporting (Sentry) | ✅ Code done across api/bot/mobile, PII scrubbing configured — needs a real DSN (see `RUNBOOK.md` §4) to activate |
| 1.7 | Secrets rotation | 🔶 Runbook written (`RUNBOOK.md` §4) — actual rotation needs the real vendor credentials from 1.1/1.2/1.5/1.6 plus Liara account access |
| 1.8 | TLS/domain/CORS allowlist | ✅ CORS code done, tested — TLS/domain is infra (`RUNBOOK.md` §6, Liara's free automatic TLS on custom domains) |
| 1.9 | Admin Panel network restriction | 🔶 Runbook written (`RUNBOOK.md` §7 — a reverse-proxy/SSO layer, since Liara doesn't document a private-networking equivalent to Railway's) — needs a Cloudflare (or equivalent) + DNS account |
| 1.10 | Deploy + CI/CD + rollback runbook | 🔶 CI deploy job rewritten for `liara deploy` (`.github/workflows/ci.yml`'s `deploy` job, gated behind a `LIARA_TOKEN_CONFIGURED` repo variable so it can't break CI before it's ready; `api/liara.json`/`bot/liara.json` added) + rollback procedure documented (`RUNBOOK.md` §8) — actually running it needs a Liara account + API token |
| 1.11 | Remove Dislike control | ✅ Done, tested |

**Verification run this session:** api — `npm run build`/`npm test` clean (294/294 unit tests), full `npm run test:e2e` clean (120/120) against a genuinely fresh database. bot — `npm run build`/`npm test` clean (48/48). mobile — `npm run typecheck` clean, `npm test` clean (68/68, one transient timeout on a re-run confirmed to be resource-contention flake, not a real regression — passed cleanly in isolation). `.github/workflows/ci.yml` validated as syntactically correct YAML after the `deploy` job was added, then again after its Liara rework. No new `npm audit` vulnerabilities were introduced by any new dependency (Kavenegar/nodemailer, Sentry ×3, AWS S3 SDK, Expo Notifications/Device — Twilio and SendGrid were both removed, not just replaced) — checked explicitly for each, not assumed.

**What's NOT done:** nothing in this session touched real external accounts — no Liara project was created, no vendor credentials were entered anywhere, no actual deploy happened, no actual backup/restore drill was performed. `RUNBOOK.md` is the handoff document for all of that.

### 1.1 — Real OTP Delivery (SMS/Email)

- **Why it matters:** The single most severe functional blocker on the whole roadmap. `OtpService.request()` only returns the raw code outside `NODE_ENV=production` — in production, a user requesting a code today receives nothing deliverable. Every email/mobile signup, login, link, and password-reset flow is a dead end for a real user.
- **Files/modules affected:** `api/src/auth/otp.service.ts` (replace the stub `logger.log` call with a real provider call), `api/src/config/env.validation.ts` + `api/.env.example` (new required provider-credential vars), likely a new `api/src/auth/sms.provider.ts`/`email.provider.ts` following the interface-plus-real-implementation pattern this codebase already uses twice (`TelegramNotifier`, `PushNotifier`).
- **Dependencies:** 0.2 (vendor + credentials).
- **Estimated complexity:** M — an established pattern to follow, not new architecture.
- **Acceptance criteria:** A real signup/login/password-reset flow, run against a real phone number and a real email address, results in an actual received SMS/email containing the code. The dev-mode code-echo (`return ... code`) remains available outside production for test convenience.
- **Test requirements:** Unit tests mocking the new provider client (success + failure/timeout paths); an e2e test confirming `OtpService.request()` invokes the provider correctly; **at least one manual real-world send** to a real phone and a real email address before sign-off — no automated test can prove third-party delivery actually arrives.

### 1.2 — Real Push Notification Delivery (FCM/APNs)

- **Why it matters:** The notification pipeline (`Activity` → `NotificationEvent` → channel dispatch) is real and correctly wired for Telegram; push is the one channel still inert, meaning any user not actively in the app or linked to Telegram receives nothing.
- **Files/modules affected:** `api/src/notifications/push-notifier.ts` (implement `RealPushNotifier`), `notifications.module.ts` (swap the DI binding from `StubPushNotifier`), mobile: a new device-token registration flow (`expo-notifications` permission request + token upload — does not exist yet), a new `POST /me/push-token` endpoint.
- **Dependencies:** 0.3 (FCM/APNs credentials).
- **Estimated complexity:** L — unlike OTP, this needs new mobile-side work (permission prompts, token registration/refresh) in addition to the backend provider swap.
- **Acceptance criteria:** A real device, after granting notification permission, receives a real push for at least one real event (e.g., challenge received) while the app is backgrounded.
- **Test requirements:** Backend unit tests for `RealPushNotifier` (mocked FCM/APNs client); e2e test confirming the token-registration endpoint persists correctly; **manual on-device verification** on at least one iOS and one Android device before sign-off.

### 1.3 — Production Postgres + Redis With Backup/PITR

- **Why it matters:** The single highest data-integrity risk on this roadmap. The product's core value proposition is permanent sporting history; local docker-compose volumes are not a production backup strategy.
- **Files/modules affected:** No application code — infrastructure provisioning only; `DATABASE_URL`/`REDIS_HOST` production env values.
- **Dependencies:** 0.1 (hosting target — determines whether this is a managed service like RDS/Cloud SQL or self-hosted with a backup cron).
- **Estimated complexity:** M.
- **Acceptance criteria:** Automated daily backups configured and confirmed running for at least 3 consecutive days; point-in-time recovery enabled where the provider supports it.
- **Test requirements:** **A real restore drill** — restore a backup to a scratch database and verify data integrity (row counts, a spot-checked known record). A backup that has never been restored is not a verified backup; this is a hard gate, not optional.

### 1.4 — Replay All Migrations Against a Fresh Database

- **Why it matters:** `20260730180000_b9_activity_types_event_poll` was hand-written without a reachable Postgres and was never applied or smoke-tested against a real database. An untested migration reaching production is a launch-day incident, not a bug ticket.
- **Files/modules affected:** `api/prisma/migrations/*` (all 17 migrations — read-only verification, not a code change), `api/prisma/schema.prisma`.
- **Dependencies:** Any reachable Postgres instance (a disposable local/CI database is sufficient — does not require 1.3 to be resolved first, and should ideally run *before* 1.3 to catch problems early and cheaply).
- **Estimated complexity:** S.
- **Acceptance criteria:** `npx prisma migrate deploy` against a genuinely empty database completes with zero errors, applying all 17 migrations in order; `npx prisma migrate status` reports "up to date."
- **Test requirements:** This task *is* the test. Follow immediately with `npx prisma db seed` and a full `npm run test:e2e` pass against the freshly-migrated database, confirming the schema tests assume matches the schema actually built from scratch.

### 1.5 — Migrate Media Storage to Object Storage

- **Why it matters:** Local-disk storage will silently and permanently lose every avatar/cover photo the moment the API runs on more than one instance or redeploys on an ephemeral filesystem — a real, currently-latent data-loss bug, not a hypothetical one.
- **Files/modules affected:** `api/src/media/multer.config.ts` (swap `diskStorage` for an S3-compatible upload), `media.controller.ts`, `main.ts` (remove/adjust `useStaticAssets`), `env.validation.ts` (new storage credentials), `PUBLIC_API_URL` handling for generated URLs.
- **Dependencies:** 0.5 (storage vendor + bucket provisioned).
- **Estimated complexity:** M.
- **Acceptance criteria:** A new avatar/cover-photo upload is stored in and served from the object storage bucket, not local disk; any pre-existing local files in a staging environment migrate across without broken links.
- **Test requirements:** Unit tests for the new storage adapter (mocked client); an integration test performing a real upload+fetch round-trip against a real (sandbox) bucket; manual verification that an uploaded photo renders correctly in the app.

### 1.6 — Crash Reporting Integration (Sentry or equivalent)

- **Why it matters:** Zero error visibility today — a data-corrupting bug would only surface when a user reports it manually, far too slow for a launch.
- **Files/modules affected:** `api/src/main.ts` (error interceptor/filter), `bot/src/index.ts`, mobile `app/_layout.tsx` (top-level error boundary + init), new SDK dependencies in `package.json`/`api/package.json`/`bot/package.json`.
- **Dependencies:** 0.4 (DSN + agreed PII-scrubbing policy).
- **Estimated complexity:** M.
- **Acceptance criteria:** A deliberately-thrown test exception in each of the three runtimes (api/bot/mobile) appears in the dashboard with no raw PII — comment/chat content and phone/email fields must be scrubbed, not merely truncated.
- **Test requirements:** Manual verification per runtime (throw a test error, confirm scrubbed arrival); a unit test confirming the scrubbing function correctly redacts known-sensitive fields given sample payloads (automated tests cannot verify third-party delivery itself).

### 1.7 — Production Secrets Rotation + Secrets Manager

- **Why it matters:** `.env.example` files intentionally contain placeholder values (`"change-me"`); shipping with placeholder or dev-reused secrets is a real credential-compromise risk the moment any log or repo access ever leaks.
- **Files/modules affected:** `api/.env.example`, `bot/.env.example`, `api/src/config/env.validation.ts` (no code change — just real values supplied at deploy time), deployment configuration for the chosen secrets facility.
- **Dependencies:** 0.1 (many hosts have a built-in secrets facility) and the new credentials from 1.1/1.2/1.5/1.6 must land in the same system.
- **Estimated complexity:** S–M depending on secrets-manager choice.
- **Acceptance criteria:** Every secret `env.validation.ts` requires (`JWT_ACCESS_SECRET`, `BOT_SERVICE_TOKEN`, `TELEGRAM_BOT_TOKEN`, DB credentials, new provider keys) has a real, randomly-generated production value stored in a secrets manager, never committed to source control.
- **Test requirements:** Boot the production API with the real secret set and confirm `env.validation.ts`'s fail-fast startup check passes; confirm no secret appears in any committed file or CI log output (grep the CI logs, not just assume).

### 1.8 — TLS/HTTPS + Real Domain + CORS Allowlist

- **Why it matters:** Bearer JWTs currently have no enforced transport encryption at the application layer; `main.ts`'s `app.enableCors()` has no origin restriction at all today (a deliberate dev-convenience choice made for the Admin app's second web client) — a real cross-origin risk once public.
- **Files/modules affected:** `api/src/main.ts` (`enableCors()` → explicit origin allowlist), infra-layer TLS termination (reverse proxy/load balancer — not application code), `PUBLIC_API_URL` and mobile app config pointed at the real domain.
- **Dependencies:** 0.1 (hosting target determines where TLS termination happens) and a registered domain.
- **Estimated complexity:** S–M.
- **Acceptance criteria:** All traffic to the production API and Admin Panel is HTTPS-only (HTTP requests redirect or are rejected); `enableCors()` accepts only the real mobile-web origin and Admin Panel origin.
- **Test requirements:** A manual `curl` test from an unlisted origin confirming CORS rejection; a manual check that plain-HTTP requests to the production domain are redirected or refused.

### 1.9 — Admin Web Panel Network Restriction

- **Why it matters:** The Admin Panel has real moderation/soft-delete/coach-verification power gated only by an application-level `isPlatformAdmin` check — otherwise reachable from anywhere on the public internet.
- **Files/modules affected:** Infra-layer only (VPN config, IP allowlist on the load balancer/reverse proxy, or a private subnet for the `admin/` deployment) — no application code changes.
- **Dependencies:** 0.1 (determines the mechanism available — e.g., security groups on AWS, Cloudflare Access, a VPN).
- **Estimated complexity:** S.
- **Acceptance criteria:** A request to the Admin Panel from outside the allowlisted network/VPN is rejected at the network layer, before ever reaching the application's own auth check.
- **Test requirements:** Manual verification from both an allowlisted and a non-allowlisted network/IP.

### 1.10 — Provision Hosting, Deploy Containers, CI/CD Deploy Stage, Rollback Runbook

- **Why it matters:** The task that actually makes the product reachable by real users. Everything else in this phase prepares for it; nothing is live until this happens.
- **Files/modules affected:** `.github/workflows/ci.yml` (add a deploy job after the existing test/build/lint gates), `api/Dockerfile`, `bot/Dockerfile`, `docker-compose.yml` (production overrides, or a replacement orchestration config depending on 0.1), a new `RUNBOOK.md` documenting rollback procedure.
- **Dependencies:** 0.1, and ideally sequenced *after* 1.1–1.9 so the first real deploy isn't immediately broken by a missing OTP/push/secrets/TLS/backup piece.
- **Estimated complexity:** L.
- **Acceptance criteria:** A deploy of `main` to production succeeds via the CI/CD pipeline (not a manual `docker build`/`docker run`); `GET /health` and `/health/ready` both return `200` from the public domain; a rollback procedure is documented and has been exercised at least once in a non-production environment.
- **Test requirements:** The CI deploy job itself is the test — it must fail loudly on a broken build/migration rather than silently partially deploying; a practice rollback drill (deploy a deliberately-broken build to staging, then execute the rollback runbook) is required before this is signed off for production use.

### 1.11 — Remove the Dislike Reaction Control (Product Bible Conflict #2 resolution)

- **Why it matters:** Closes the one remaining Bible conflict that requires an actual code change (0.7's decision) rather than just documentation. The Bible mandates a single "❤️ Appreciate" reaction (Chapter 13 §6) and explicitly discourages public negativity (Article 17); `ActionBar` currently renders a Dislike (thumbs-down) control on every card. It is not persisted to any backend model today, so removal has zero data-migration cost.
- **Files/modules affected:** `src/components/ui.tsx` (`ActionBar` component — remove the `disliked` state, the thumbs-down `Pressable`, and the `a11y_dislike` accessibility label wiring), `src/i18n/index.ts` (retire the now-unused `a11y_dislike` key across all 5 locales, following this repo's own convention of not leaving dead i18n keys behind).
- **Dependencies:** 0.7 (decided).
- **Estimated complexity:** S — small, contained UI removal with no backend/schema involvement.
- **Acceptance criteria:** No Dislike control renders anywhere `ActionBar` is used; Like continues to function exactly as before; no console/typecheck errors from the removed state/props.
- **Test requirements:** Update `src/components/__tests__/ui.test.tsx`'s existing `ActionBar` coverage to assert the Dislike control is absent (rather than testing its now-removed behavior); `npm run typecheck` clean; manual visual check that card layouts don't leave an awkward gap where the control used to be.

---

## Product Bible Conflicts

**All 4 original conflicts now have a recorded decision** — 2 resolved by the founder editing the Bible directly (verified by re-extracting and diffing the document), and the remaining 3 resolved by founder approval of the recommended options (2026-08-02, see task 0.7 above). Recorded here for reference:

- **Coaching** was removed from Chapter 1's V1.0 exclusion list — the shipped Coach & Student system is now explicitly in scope. No further action needed.
- **The Chat prohibition** ("No private messaging. No chat. No stories. No disappearing content.") was removed from Chapter 13 §4 — the shipped Chat/messaging system is now permitted by the Bible as written. No further action needed.

**The remaining 3 conflicts (renumbered below) are now approved-decided, not open.** None of these blocked a technical launch — the product functions correctly with them as-built — the governance gap is now closed for all 4.

### Conflict 1 — Follow as the Primary/Sole Relationship — ✅ APPROVED: Option A (+ Option B post-launch)

- **Current implementation:** Phase 5 removed the two-tier Connection/Follow model; `Follow` (`ProfileVisibilityService`) is now the sole relationship-based visibility mechanism, with `Relationship{type:'connection'}` kept only as dead historical data.
- **Bible principle violated:** Chapter 3 (Users, Identity & Social Graph), §7 — *"Rally does NOT use 'Followers' as its primary relationship. Instead it builds meaningful sports relationships"* (Friend, Opponent, Doubles Partner, Coach, Student, Club Member, Tournament Organizer, Club Admin, Referee, Manager).
- **Options:**
  - **A.** Keep Follow-only as the shipped, tested design; formally amend the Bible. This was already a deliberate, founder-confirmed decision (Phase 5), not an oversight.
  - **B.** Add a lightweight "meaningful relationship" layer on top of Follow (e.g., auto-derived Opponent/Doubles-Partner/Club-Member tags computed from match/membership history, surfaced on the profile) without touching Follow's role as the visibility mechanism — narrows the gap without re-opening Phase 5's settled architecture.
  - **C.** Revert Phase 5 and rebuild the original two-tier Connection/Follow model — high cost, re-opens a decision already made once with full context.
- **Approved decision:** **Option A now; Option B as a real, non-blocking post-launch enhancement.** Amend the Bible to reflect the shipped design (documentation only — no code change). If the "meaningful relationships" richness is wanted later, it's new scope building on Follow, not a reversal.

### Conflict 2 — Dual Like/Dislike Reactions — ✅ APPROVED: Option A

- **Current implementation:** `ActionBar` (`src/components/ui.tsx`) renders both a Like (heart) and a Dislike (thumbs-down) control on every card. Dislike is cosmetic/local-only (not persisted to any backend model) but is visibly present and interactive.
- **Bible principle violated:** Chapter 13, §6 — *"Version 1.0 supports only one reaction: ❤️ Appreciate... One reaction keeps the interface simple"*; and Article 17 — *"Encourage Positive Competition... reward Respect, Consistency, Participation, Sportsmanship. Not humiliation."*
- **Options:**
  - **A.** Remove the Dislike control entirely, keeping only Like — low-risk (no persisted model to migrate) and brings this fully in line with the Bible.
  - **B.** Keep both, but make Dislike a private-only quality signal (feeds moderation/ranking, never shown publicly, never notifies the target) — preserves a feedback mechanism without the public negativity the Bible objects to.
  - **C.** Keep as-is; amend the Bible to permit a dual-reaction model.
- **Approved decision:** **Option A.** Remove the Dislike control to match the Bible — tracked as execution task **1.11** in Phase 1 (a real, small code change, not yet implemented — awaiting Phase 1 approval).

### Conflict 3 — Chronological (Not Importance-Ranked) Feed — ✅ APPROVED: Option A

- **Current implementation:** `ActivityService.listMyFeed` orders strictly by `orderBy: { createdAt: 'desc' }` — a plain reverse-chronological timeline with community/participation privacy filtering, but no relevance/importance scoring, diversity control, or aggregation of similar events.
- **Bible principle violated:** Article 14 (a top-25 constitutional article) — *"Feed Is Not A Timeline... Rally chooses meaningful. The Feed should surface importance, not simply recency."* Chapter 5 (Feed Engine) elaborates a full ranking model (importance score, community relevance, story value, diversity, aggregation) with no equivalent in the current implementation.
- **Options:**
  - **A.** Keep chronological ordering for beta launch; treat the full importance-ranking engine as explicit, scoped post-launch work — a genuinely larger feature (needs an importance-score field, a ranking algorithm, and real usage data to tune against that doesn't exist pre-launch anyway).
  - **B.** Ship a minimal, deterministic relevance boost before launch (e.g., same-club/ladder events rank above unrelated ones; milestone-type activities get a fixed importance bump) without building the full Bible-described engine — a middle ground.
  - **C.** Amend the Bible to accept chronological ordering as the permanent v1.0 design.
- **Approved decision:** **Option A.** Deferred explicitly to Phase 6 (Post-Launch) of the Launch Plan. The Bible is left **unamended** on this point by design — acknowledged as a known, tracked, intentionally-deferred gap rather than reclassified as a permanent decision, so it stays on the roadmap rather than disappearing.

---

*No code was changed in the preparation of this roadmap. Awaiting approval before any implementation begins.*
