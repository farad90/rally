# Rally — VPS Deploy Runbook (current, authoritative)

Supersedes `RUNBOOK.md` (Liara-specific, now historical — see the notice at its top). The prior hosting account lapsed unrenewed and was deleted along with its DB/Redis/Object Storage. This runbook is built around not repeating that: backups are uploaded off the VPS, to a provider independent of the VPS's own billing account, on a schedule that runs whether or not anyone remembers to check on it.

Everything in this repo is ready for this path already — `api/Dockerfile`, `bot/Dockerfile`, `docker-compose.yml` (now hardened: Postgres/Redis/api bind to `127.0.0.1` only, plus a `caddy` service for TLS + serving the web app), and `deploy/` (this runbook's scripts).

---

## 0. Recommended provider: ArvanCloud

Chosen for two reasons specific to this project: Iranian Rial billing (the thing that made Liara the right call originally, per `RUNBOOK.md`), and its **Cloud Server** (VPS) product bills pay-as-you-go by the hour/day rather than a fixed prepaid term — closer to "keep a balance funded" than "renew by a deadline or lose everything," which is a real, if partial, mitigation for exactly what happened last time. Its **Object Storage** is genuinely S3-compatible (endpoint like `https://s3.ir-thr-at1.arvanstorage.ir`, access/secret key from its own dashboard) — useful as the backup target, though see §6 for why it should NOT be the *only* backup target. [ArvanCloud Cloud Server](https://www.arvancloud.ir/en/products/cloud-server) · [Object Storage](https://www.arvancloud.ir/en/products/cloud-storage) · [Object Storage credentials docs](https://docs.arvancloud.ir/en/developer-tools/sdk/object-storage/credentials/).

Any Ubuntu 22.04/24.04 VPS from any provider (پارس‌پک، آروادادا، …) works identically with everything below — nothing here is Arvan-specific except §6's exact endpoint format.

**Sizing:** api + bot + Postgres + Redis + Caddy on one box is light. 2 vCPU / 2-4GB RAM is comfortable; `deploy/bootstrap.sh` adds a 2GB swapfile automatically if the box has less RAM than that, so a 1GB plan can still work for early traffic.

**Billing — the actual fix for what happened:** whatever you pick, enable auto-recharge/auto-debit on the account if the provider offers it, rather than a single manual top-up. Set a calendar reminder too, but treat it as a backstop, not the plan — this exact plan ("I'll remember to renew") is what failed last time.

---

## 1. Provision + DNS

1. Create the VPS (Ubuntu 22.04 or 24.04, the sizing above). Note its public IP.
2. Buy/use a domain. Add two DNS **A records** pointing at the VPS IP: the main domain (e.g. `rally.example.com`) for the web app, and an `api.` subdomain (e.g. `api.rally.example.com`) for the backend. Both must resolve before Caddy can issue TLS certificates in §4.

## 2. Bootstrap the server

SSH in as root, then:

```bash
git clone <this repo's URL> /opt/rally
cd /opt/rally
bash deploy/bootstrap.sh
```

This installs Docker Engine + Compose plugin, `rclone`, a `ufw` firewall open only on 22/80/443, and a swapfile if needed. Idempotent — safe to re-run.

## 3. Configure secrets

```bash
cp api/.env.example api/.env
cp bot/.env.example bot/.env
cp deploy/.env.example .env
```

- `api/.env` / `bot/.env`: fill in **fresh, production-only** secrets — `RUNBOOK.md` §4's table of exactly which vars and how to generate each is still accurate (JWT secrets, `BOT_SERVICE_TOKEN` matching between api/bot, `TELEGRAM_BOT_TOKEN`, SMTP creds, `OBJECT_STORAGE_*` if you want avatar/media uploads on Arvan Object Storage too, `SENTRY_DSN` if used). Never reuse a local dev value. Set `PORT=3000` (Caddy expects it), `ALLOWED_ORIGINS` to `https://<DOMAIN>` and `https://<API_DOMAIN>`, `DATABASE_URL`/`REDIS_HOST` stay as the compose-network values already in `docker-compose.yml` (don't override — that file sets them for you).
- `.env` (repo root): set `DOMAIN` and `API_DOMAIN` to the two real domains from §1.

## 4. Build the web app and start everything

```bash
cd /opt/rally/web && npm ci && npm run build   # produces web/dist, which Caddy serves directly
cd /opt/rally
docker compose --profile full up -d --build
```

First boot: Caddy requests real Let's Encrypt certificates for both domains automatically (needs §1's DNS already resolving). Watch it: `docker compose logs -f caddy`.

**Verify:**
```bash
curl -I https://<API_DOMAIN>/health/ready   # expect 200, {"status":"ok",...}
curl -I https://<DOMAIN>                    # expect 200, the SPA shell
```

## 5. Redeploying after a code change

```bash
cd /opt/rally && git pull
cd web && npm ci && npm run build && cd ..
docker compose --profile full up -d --build
```

No zero-downtime story here yet (a few seconds of restart on `api`) — fine at this stage; real blue/green is future scope if it's ever needed.

## 6. Backups — off the VPS, off the primary vendor account

This is the part that actually matters. `deploy/backup.sh` dumps Postgres, gzips it, and uploads via `rclone` to a **required primary remote** and a **strongly recommended secondary remote on a genuinely different provider** — so losing access to any one account (VPS provider, Object Storage provider) can't take the backups down with it, the exact failure that just happened.

**One-time setup, on the VPS:**

```bash
rclone config
```

- **Primary** (name it `arvan`): choose `s3`, provider `Other`, endpoint `https://s3.ir-thr-at1.arvanstorage.ir` (or your bucket's actual region — check the Object Storage dashboard), access/secret key from Arvan's Object Storage credentials page. Create a bucket named e.g. `rally-backups` first (Arvan console or `rclone mkdir arvan:rally-backups`).
- **Secondary** (name it `gdrive`, strongly recommended): choose `drive` (Google Drive) — free, and critically on a **different company, different billing relationship** than whatever hosts the VPS/primary storage. `rclone config` walks through the OAuth flow.

Then:

```bash
export RCLONE_REMOTE_PRIMARY=arvan:rally-backups
export RCLONE_REMOTE_SECONDARY=gdrive:rally-backups   # omit only if you accept the single-vendor risk — not recommended
bash deploy/backup.sh   # run once by hand to confirm it works end to end
```

**Cron it** (`crontab -e` as root, daily at 03:30 server time):

```
30 3 * * * RCLONE_REMOTE_PRIMARY=arvan:rally-backups RCLONE_REMOTE_SECONDARY=gdrive:rally-backups /opt/rally/deploy/backup.sh >> /var/log/rally-backup.log 2>&1
```

Check `/var/log/rally-backup.log` occasionally — cron fails silently otherwise, which is its own version of the same trap.

## 7. Restore — and actually test it once, now

A backup nobody has restored is not a verified backup — this was already written down in `RUNBOOK.md` §2 before the incident and never actually done. Do it now, before this VPS is the only place Rally lives:

```bash
export RCLONE_REMOTE_PRIMARY=arvan:rally-backups
deploy/restore.sh list             # see what's there
deploy/restore.sh latest --scratch # restores into a throwaway DB, never touches the live one
```

Then spot-check row counts (`deploy/restore.sh`'s own output tells you the exact command), and drop the scratch DB when satisfied. `deploy/restore.sh latest` (no `--scratch`) is the real-recovery path — it requires typing `rally` to confirm before it overwrites the live database, on purpose.

## 8. Admin Panel + CI

Not covered here yet — `admin/` can be added to `docker-compose.yml`/Caddy the same way `web/` was, when wanted. The old Liara-based CI auto-deploy job in `.github/workflows/ci.yml` has been hard-disabled (it targets an account that no longer exists) rather than deleted, so its history stays intact; a real SSH-based CI deploy to this VPS is reasonable follow-up work once the server is actually up and its access details are known — deploys are manual (§5) until then.
