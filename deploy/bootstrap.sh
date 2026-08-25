#!/usr/bin/env bash
# Rally — one-time VPS setup. Run as root on a fresh Ubuntu 22.04/24.04
# server (the default image on most Iranian VPS providers). Idempotent —
# safe to re-run.

set -euo pipefail

echo "[bootstrap] updating packages..."
apt-get update -y
apt-get upgrade -y

echo "[bootstrap] installing Docker Engine + Compose plugin..."
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi

echo "[bootstrap] installing rclone (for off-VPS backups)..."
if ! command -v rclone >/dev/null 2>&1; then
  curl -fsSL https://rclone.org/install.sh | bash
fi

echo "[bootstrap] installing ufw firewall and opening only 22/80/443..."
apt-get install -y ufw
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

# Budget Iranian VPS plans commonly ship with 1-2GB RAM — a swapfile
# keeps `docker compose --profile full up -d --build` (which briefly
# runs api's TypeScript build inside the container) from getting OOM-
# killed. Skipped if a swapfile already exists or the machine already
# has real swap.
if [ ! -f /swapfile ] && [ "$(swapon --show | wc -l)" -eq 0 ]; then
  echo "[bootstrap] no swap detected — creating a 2G swapfile..."
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

mkdir -p /var/backups/rally

cat <<'EOF'

[bootstrap] done. Next steps (see deploy/RUNBOOK-VPS.md for full detail):

  1. Clone the repo here and cd into it.
  2. Copy api/.env.example -> api/.env, bot/.env.example -> bot/.env,
     fill in real production secrets (never reuse local dev values).
  3. Copy deploy/.env.example -> .env at the repo root, set DOMAIN/API_DOMAIN.
  4. Point both domains' DNS A records at this server's IP.
  5. cd web && npm ci && npm run build   (produces web/dist, which Caddy serves)
  6. docker compose --profile full up -d --build
  7. rclone config   (set up the primary + secondary backup remotes)
  8. Add deploy/backup.sh to root's crontab (see the runbook).
  9. Run a restore drill: deploy/restore.sh latest --scratch

EOF
