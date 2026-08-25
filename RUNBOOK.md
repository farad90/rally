# Rally — Production Runbook (Liara — SUPERSEDED, kept for history)

> **2026-08-24: the Liara account described in this file lapsed (unrenewed) and was deleted, taking its hosted DB/Redis/Object Storage with it — everything.** This is exactly the failure mode §2's own "backups must be verified with a real restore drill" warning was written to prevent, and that drill never actually got run before the account was lost. Hosting has moved to a self-managed VPS with backups uploaded to storage independent of the VPS's own vendor account — see **`deploy/RUNBOOK-VPS.md`**, the current, authoritative deploy doc. This file is kept only as a historical record of the Liara-specific setup; don't follow it for a real deploy anymore.

Covers the infrastructure-only Phase 1 launch-blocker tasks that require real account access the assistant does not have (Liara, Sentry, Expo/EAS): **1.3** (production DB/Redis + backups), **1.7** (secrets rotation), **1.9** (Admin Panel network restriction), and **1.10** (deploy + rollback). Every application-code change these tasks depend on is already implemented and tested (see `EXECUTION-ROADMAP.md`'s Phase 1 status) — what remains is provisioning real infrastructure and supplying real credentials.

**Vendor note:** originally scoped as Railway (hosting) + Twilio+SendGrid (OTP delivery). Hosting moved to **Liara** (hosting + DB/Redis + Object Storage) — a founder decision made for two reasons: Twilio/SendGrid are sanctions-blocked for Iranian numbers/developers, and Railway's free tier gave no real backup capability, while Liara's managed Postgres/Redis include automatic daily backups by default. `api/liara.json`/`bot/liara.json` declare each service's Docker-platform deploy config, reusing the exact Dockerfiles A7/C9 already built — no Dockerfile changes were needed for this hosting switch.

**OTP delivery note (2026-08-04):** mobile (SMS) signup/login was deferred to v2 as a deliberate launch-scoping decision — the "Mobile" button was removed from the signup/login/forgot-password screens (`src/components/auth.tsx`, `app/(auth)/forgot-password.tsx`, `app/settings/account.tsx`) rather than shipped silently broken with no SMS vendor configured. **Kavenegar is therefore not needed for this launch** — `KavenegarSmsProvider` (`api/src/auth/sms.provider.ts`) stays in the codebase, genuinely unused until v2 re-enables the mobile button, no code changes needed to bring it back. Email OTP stays in v1 scope; the founder chose **Gmail SMTP** over Liara's own SMTP email product specifically to avoid needing a purchased domain just for this — `SmtpEmailProvider` (`api/src/auth/email.provider.ts`) is generic SMTP, so this was a config choice, not a code change; switching to Liara's email service (or any other SMTP provider) later only means changing the `SMTP_*` env values.

---

## 1. Accounts to create

| Vendor | Used for | Blocks |
|---|---|---|
| [Liara](https://liara.ir) | Hosting (api, bot apps; Postgres, Redis, Object Storage) | 1.3, 1.5, 1.10 |
| A Gmail account with an [App Password](https://myaccount.google.com/apppasswords) | Email OTP delivery (SMTP) | 1.1 (code done, needs credentials) |
| [Sentry](https://sentry.io) | Crash reporting | 1.6 (code done, needs DSN) |
| [Expo/EAS](https://expo.dev) | Push notifications | 1.2 (code done, needs `eas init`) |
| A domain registrar | Production domain (still needed for 1.8/1.10 — no longer needed for email) | 1.8, 1.10 |

~~[Kavenegar](https://kavenegar.com)~~ — not needed for this launch; SMS OTP delivery is deferred to v2 (see the OTP delivery note above).

---

## 2. Provision production Postgres + Redis (Task 1.3)

1. In the Liara console, create a **PostgreSQL** database (DBaaS section) and a **Redis** database — each is a separate managed service with its own connection details shown in its dashboard.
2. **Backups are automatic and daily by default** on Liara's managed databases (confirmed via Liara's own docs: "پشتیبان‌گیری از دیتابیس‌ها در لیارا به‌صورت روزانه و خودکار انجام می‌شود" — backups happen daily and automatically). You can also trigger a one-off backup any time from the database's **backup management** menu ("ایجاد فایل پشتیبان" button) — do this immediately before any risky migration or manual data operation, don't rely solely on the daily cadence for that.
3. **Perform a real restore drill before going live.** This is not optional — a backup that has never been restored is not a verified backup:
   - Create a scratch Postgres database (a second, throwaway Liara DB, or local Docker).
   - Download the backup file from the database's backup menu and restore it with `pg_restore -h DB_HOST -p DB_PORT -U DB_USERNAME -F c --create -d postgres /path/to/backup-file.dump` (Liara's own documented restore command shape) against the scratch instance.
   - Spot-check: row counts on a few core tables (`users`, `competitions`, `results`) and one known record's content.
   - Document the actual restore command/steps you used here once done, so the next incident doesn't start from zero.
4. Copy the resulting `DATABASE_URL` and `REDIS_HOST`/`REDIS_PORT` into the `api` service's environment (see §4 below) — do **not** reuse the local dev `docker-compose.yml` values.

---

## 3. Object storage bucket (Task 1.5 — code already done)

`api/src/media/object-storage.service.ts` already supports any S3-compatible provider, unchanged by this hosting switch — Liara's Object Storage product is itself S3-compatible.

1. Create an Object Storage bucket in the Liara console.
2. Note its endpoint URL, bucket name, access key, and secret key from the bucket's settings.
3. Set the bucket's public-read policy (or front it with a CDN) and note the resulting public base URL.
4. Set the six `OBJECT_STORAGE_*` env vars on the `api` service (see `api/.env.example` for the exact names and §4 below).
5. Verify: upload a test avatar through the running app and confirm the returned URL is the object-storage URL, not `localhost/uploads/...`.

---

## 4. Secrets rotation (Task 1.7)

**Every secret below must be a freshly generated, production-only value — never reuse a local `.env` value, and never commit any of these.**

| Variable | How to generate | Where it's used |
|---|---|---|
| `JWT_ACCESS_SECRET` | `openssl rand -base64 48` | `api` service env |
| `BOT_SERVICE_TOKEN` | `openssl rand -base64 32` | Both `api` and `bot` services — **must match exactly between the two** |
| `TELEGRAM_BOT_TOKEN` | From @BotFather | `api` and `bot` services |
| `DATABASE_URL`, `REDIS_HOST`/`REDIS_PORT` | From the Liara Postgres/Redis databases' own connection-details panels (§2) | `api` service |
| `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS`/`SMTP_FROM_EMAIL` | Gmail SMTP: `smtp.gmail.com` / `587` / your Gmail address / a Google **App Password** (not your normal password — requires 2-Step Verification enabled first, generated at [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)) / the same Gmail address | `api` service |
| ~~`KAVENEGAR_API_KEY`/`KAVENEGAR_OTP_TEMPLATE`~~ | Not needed for this launch — SMS OTP is deferred to v2 | — |
| `OBJECT_STORAGE_*` (6 vars) | From §3 above | `api` service |
| `SENTRY_DSN` | From the Sentry project settings (api/bot) and a second DSN for the mobile Sentry project | `api`, `bot` service env; `EXPO_PUBLIC_SENTRY_DSN` for mobile build |
| `ALLOWED_ORIGINS` | The real mobile-web + Admin Panel origins, comma-separated | `api` service |
| `PUBLIC_API_URL` | The real production API domain | `api` service |

Set all of these directly in **each Liara app's environment variables panel** (dashboard, or `envs` in `api/liara.json`/`bot/liara.json` if you'd rather version-control the *names* — never commit real values there) — that IS the secrets manager for this stage; a dedicated tool (Doppler, AWS Secrets Manager) is real future scope once there's a reason to need one beyond what Liara's own env var storage provides.

For the **CI deploy job** (`.github/workflows/ci.yml`'s `deploy` job): add `LIARA_API_TOKEN` as a **GitHub Actions repository secret** (Settings → Secrets and variables → Actions → New repository secret), generated from the Liara console's API-token/access-key settings. Then add three **repository variables** (same page, "Variables" tab): `LIARA_TOKEN_CONFIGURED` = `true` (the explicit on/off switch the deploy job checks), `LIARA_API_APP_NAME`/`LIARA_BOT_APP_NAME` = the two app names you chose when creating them in the Liara console, and `RALLY_API_URL` = the real production API URL (used for the post-deploy smoke test).

**Verification:** boot the `api` service with the real secret set and confirm `env.validation.ts`'s fail-fast startup check passes (it will refuse to boot if anything required is missing or malformed). Grep the Liara deploy logs and GitHub Actions logs to confirm no secret value appears in plain text anywhere.

---

## 5. Push notifications — EAS project (Task 1.2 — code already done)

The mobile app's push-token registration (`src/lib/push.ts`) is a silent no-op until an EAS project exists:

1. `npx eas init` from the repo root (requires logging into an Expo account) — this populates `extra.eas.projectId` in `app.json`.
2. Commit the updated `app.json`.
3. Rebuild the app (a new EAS build, or a fresh `expo start` for local testing) — push registration will now actually run for real devices.
4. iOS specifically also needs a real Apple Developer account; EAS will prompt for/manage the APNs key during the build.

---

## 6. TLS / domain (Task 1.8 — code already done)

CORS allowlisting (`ALLOWED_ORIGINS`) is implemented; TLS termination and the domain itself are infrastructure:

1. In the `api` app's **Domains** section in the Liara console, click "add domain" and enter your domain (or subdomain).
2. Point your domain's DNS at the record Liara shows you there; Liara issues and renews a free TLS certificate automatically once DNS resolves (an ACME-challenge DNS record is used to verify ownership — Liara's console walks through the exact record to add).
3. Set `PUBLIC_API_URL` (§4) to the real `https://` domain.
4. Set `ALLOWED_ORIGINS` (§4) to the real mobile-web + Admin Panel origins.
5. Verify: `curl -I https://your-domain/health` returns `200` over HTTPS; a request from `curl -H "Origin: https://evil.example" https://your-domain/...` gets rejected by CORS.

---

## 7. Admin Web Panel network restriction (Task 1.9)

The Admin Panel (`admin/`) has real moderation power gated only by the `isPlatformAdmin` application check today. Add a network-layer restriction on top — Liara's own console/docs were checked during this rewrite and don't document a private-networking feature equivalent to Railway's, so the only currently-confirmed option is a reverse-proxy layer in front of the app's public URL:

- Put the admin app's public Liara domain behind **Cloudflare Access** (or an equivalent SSO-gated reverse proxy) — DNS for the admin subdomain points at Cloudflare, which enforces a second authentication factor before any request reaches the Liara app at all.
- If Liara later ships IP-allowlisting or private networking for App Platform services, re-check their docs and prefer that (simpler, one less hop) — not assumed here since it isn't confirmed to exist today.

Verify: confirm a request to the Admin Panel's URL from outside the chosen restriction is rejected at the network layer, before it ever reaches the app's own login screen.

---

## 8. Deploying (Task 1.10)

Once §§2–7 above are done:

1. Create two apps in the Liara console — one for `api`, one for `bot` — both as **Docker** platform apps. Note the exact app names you choose; they go into the CI variables below.
2. Add `LIARA_API_TOKEN` (secret) and `LIARA_TOKEN_CONFIGURED=true` + `LIARA_API_APP_NAME` + `LIARA_BOT_APP_NAME` + `RALLY_API_URL` (variables) to the GitHub repo, per §4.
3. Push to `main`/`master` — the `deploy` job in `.github/workflows/ci.yml` runs automatically after every other CI gate (typecheck/build/test/lint across mobile/api/bot/admin) passes, deploys both `api` and `bot` to Liara via `liara deploy` (reading each service's own `liara.json` for its Docker platform/port/health-check config), then polls `/health/ready` on the real domain to confirm the deploy actually took before marking the job green.
4. **Before the first real production deploy, do a practice rollback drill against a throwaway Liara app** (not the real production one): deploy a deliberately-broken build, confirm the smoke-test step correctly fails, then perform the rollback below.

### Rollback procedure

Liara's console was checked during this rewrite for a one-click "redeploy previous build" feature; none was confirmed in the documentation available at the time of writing — **check the app's own dashboard directly for a release-history/redeploy option before assuming it doesn't exist.** Absent that, the universally-safe fallback (works regardless of what the dashboard offers) is redeploying from a known-good commit via the same CI pipeline that shipped it:

1. Identify the last known-good commit on `main`/`master` (the one before the bad release).
2. `git revert` the bad commit(s) (preferred — keeps history honest about what happened) or, if that's not clean, check out the known-good commit and push it as a new commit to `main`/`master`.
3. Pushing triggers the same `deploy` job again, which rebuilds and redeploys both `api`/`bot` from that known-good code via `liara deploy`, then re-runs the smoke test.
4. Confirm recovery: `curl https://your-domain/health/ready` returns `200` again.
5. **Database migrations are forward-only and are not automatically reverted by a code rollback.** If the bad release included a migration, a code-only rollback leaves the database on the newer schema while the app runs older code — check whether the rolled-back code is still compatible with the current schema before assuming a plain redeploy fully fixes the incident. If not, a manual, deliberate down-migration (hand-written, since Prisma migrations don't auto-generate a down script) is needed — do this carefully, on a system already under incident pressure, and prefer restoring from the pre-migration backup (§2) if the data impact is uncertain.
6. Post-incident: record what broke and why in this file, so the next on-call has the specific failure mode documented, not just the generic procedure.

---

*This runbook will need real values (URLs, dashboard screenshots of settings, the actual restore-drill steps performed) filled in as each section above is executed with real account access — placeholders/instructions only until then.*
