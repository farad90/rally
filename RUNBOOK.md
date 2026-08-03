# Rally — Production Runbook

Covers the infrastructure-only Phase 1 launch-blocker tasks that require real account access the assistant does not have (Railway, Kavenegar, Liara, Sentry, Expo/EAS): **1.3** (production DB/Redis + backups), **1.7** (secrets rotation), **1.9** (Admin Panel network restriction), and **1.10** (deploy + rollback). Every application-code change these tasks depend on is already implemented and tested (see `EXECUTION-ROADMAP.md`'s Phase 1 status) — what remains is provisioning real infrastructure and supplying real credentials.

**Vendor note:** SMS/email OTP delivery was originally scoped as Twilio+SendGrid; both are sanctions-blocked for Iranian numbers/developers, so the founder switched to Kavenegar (SMS) + Liara's SMTP email service (see `api/src/auth/sms.provider.ts`/`email.provider.ts`). The hosting vendor (Railway, referenced throughout this doc) is a separate decision still using Railway at the time of writing — a Liara hosting migration is a real, larger follow-up not yet executed.

---

## 1. Accounts to create

| Vendor | Used for | Blocks |
|---|---|---|
| [Railway](https://railway.app) | Hosting (api, bot, Postgres, Redis) | 1.3, 1.10 |
| [Kavenegar](https://kavenegar.com) | SMS OTP delivery | 1.1 (code done, needs credentials + an approved OTP template) |
| [Liara](https://liara.ir) (email service) | Email OTP delivery (SMTP) | 1.1 (code done, needs credentials) |
| [Sentry](https://sentry.io) | Crash reporting | 1.6 (code done, needs DSN) |
| [Expo/EAS](https://expo.dev) | Push notifications | 1.2 (code done, needs `eas init`) |
| An S3-compatible storage provider (Railway's own bucket add-on, Cloudflare R2, etc.) | Media uploads | 1.5 (code done, needs credentials) |
| A domain registrar | Production domain | 1.8, 1.10 |

---

## 2. Provision production Postgres + Redis (Task 1.3)

1. In the Railway project, add a **Postgres** and a **Redis** plugin (Railway provisions both as managed services with connection strings auto-populated as env vars).
2. **Enable backups.** Railway's Postgres plugin supports scheduled backups in its settings — enable daily backups at minimum. If Railway's built-in backup retention doesn't meet your needs, add a scheduled job (Railway Cron or a GitHub Actions scheduled workflow) running `pg_dump` to an S3-compatible bucket on a daily cadence.
3. **Perform a real restore drill before going live.** This is not optional — a backup that has never been restored is not a verified backup:
   - Create a scratch Postgres instance (a second Railway service, or local Docker).
   - Restore the most recent backup into it.
   - Spot-check: row counts on a few core tables (`users`, `competitions`, `results`) and one known record's content.
   - Document the actual restore command/steps you used here once done, so the next incident doesn't start from zero.
4. Copy the resulting `DATABASE_URL` and `REDIS_HOST`/`REDIS_PORT` into the `api` service's environment (see §4 below) — do **not** reuse the local dev `docker-compose.yml` values.

---

## 3. Object storage bucket (Task 1.5 — code already done)

`api/src/media/object-storage.service.ts` already supports any S3-compatible provider. Using Railway's own bucket add-on (per the founder's Phase 0 decision):

1. Add the object storage plugin/add-on in the Railway project.
2. Note its endpoint, bucket name, access key ID, and secret access key.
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
| `DATABASE_URL`, `REDIS_HOST`/`REDIS_PORT` | From Railway's Postgres/Redis plugins (§2) | `api` service |
| `KAVENEGAR_API_KEY`/`KAVENEGAR_OTP_TEMPLATE` | From the Kavenegar dashboard — the template must be pre-approved for OTP delivery | `api` service |
| `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS`/`SMTP_FROM_EMAIL` | From Liara's email service dashboard | `api` service |
| `OBJECT_STORAGE_*` (6 vars) | From §3 above | `api` service |
| `SENTRY_DSN` | From the Sentry project settings (api/bot) and a second DSN for the mobile Sentry project | `api`, `bot` service env; `EXPO_PUBLIC_SENTRY_DSN` for mobile build |
| `ALLOWED_ORIGINS` | The real mobile-web + Admin Panel origins, comma-separated | `api` service |
| `PUBLIC_API_URL` | The real production API domain | `api` service |

Set all of these directly in **Railway's environment variables UI** for each service (`api`, `bot`) — that IS the secrets manager for this stage; a dedicated tool (Doppler, AWS Secrets Manager) is real future scope once there's a reason to need one beyond what Railway's own env var storage provides.

For the **CI deploy job** (`.github/workflows/ci.yml`'s `deploy` job, added this pass): add `RAILWAY_TOKEN` as a **GitHub Actions repository secret** (Settings → Secrets and variables → Actions → New repository secret), generated from Railway's account settings (a project-scoped token, not your personal account token). Then add two **repository variables** (same page, "Variables" tab): `RAILWAY_TOKEN_CONFIGURED` = `true` (the explicit on/off switch the deploy job checks) and `RALLY_API_URL` = the real production API URL (used for the post-deploy smoke test).

**Verification:** boot the `api` service with the real secret set and confirm `env.validation.ts`'s fail-fast startup check passes (it will refuse to boot if anything required is missing or malformed). Grep the Railway deploy logs and GitHub Actions logs to confirm no secret value appears in plain text anywhere.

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

1. Point your domain's DNS at the Railway-provided endpoint (Railway issues a TLS cert automatically for custom domains).
2. Set `PUBLIC_API_URL` (§4) to the real `https://` domain.
3. Set `ALLOWED_ORIGINS` (§4) to the real mobile-web + Admin Panel origins.
4. Verify: `curl -I https://your-domain/health` returns `200` over HTTPS; a request from `curl -H "Origin: https://evil.example" https://your-domain/...` gets rejected by CORS.

---

## 7. Admin Web Panel network restriction (Task 1.9)

The Admin Panel (`admin/`) has real moderation power gated only by the `isPlatformAdmin` application check today. Add a network-layer restriction on top, using whichever of these Railway supports at the time you deploy:

- **Simplest:** Railway private networking — deploy the admin service without a public domain, and access it only via a VPN/tunnel into the Railway project's private network.
- **Alternative:** a reverse proxy (e.g. Cloudflare Access, or an nginx sidecar) in front of the admin service's public URL, requiring a second authentication factor (e.g. Cloudflare Access's own SSO) before any request reaches the app.

Verify: confirm a request to the Admin Panel's URL from outside the chosen restriction is rejected at the network layer, before it ever reaches the app's own login screen.

---

## 8. Deploying (Task 1.10)

Once §§2–7 above are done:

1. Add `RAILWAY_TOKEN` (secret) and `RAILWAY_TOKEN_CONFIGURED=true` + `RALLY_API_URL` (variables) to the GitHub repo, per §4.
2. Push to `main`/`master` — the `deploy` job in `.github/workflows/ci.yml` runs automatically after every other CI gate (typecheck/build/test/lint across mobile/api/bot/admin) passes, deploys both `api` and `bot` to Railway via `railway up`, then polls `/health/ready` on the real domain to confirm the deploy actually took before marking the job green.
3. **Before the first real production deploy, do a practice rollback drill in a non-production Railway environment** (Railway supports environment forking/staging environments): deploy a deliberately-broken build, confirm the smoke-test step correctly fails, then perform the rollback below.

### Rollback procedure

Railway keeps a deployment history per service:

1. Open the `api` (or `bot`) service in the Railway dashboard.
2. Go to the **Deployments** tab — find the last known-good deployment.
3. Click **Redeploy** on that entry. Railway re-deploys that exact build without needing a new git push.
4. Confirm recovery: `curl https://your-domain/health/ready` returns `200` again.
5. **Database migrations are forward-only and are not automatically reverted by a code rollback.** If the bad release included a migration, a code-only rollback leaves the database on the newer schema while the app runs older code — check whether the rolled-back code is still compatible with the current schema before assuming a plain redeploy fully fixes the incident. If not, a manual, deliberate down-migration (hand-written, since Prisma migrations don't auto-generate a down script) is needed — do this carefully, on a system already under incident pressure, and prefer restoring from the pre-migration backup (§2) if the data impact is uncertain.
6. Post-incident: record what broke and why in this file, so the next on-call has the specific failure mode documented, not just the generic procedure.

---

*This runbook will need real values (URLs, dashboard screenshots of settings, the actual restore-drill steps performed) filled in as each section above is executed with real account access — placeholders/instructions only until then.*
