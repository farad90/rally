#!/usr/bin/env bash
# Rally — daily Postgres backup, uploaded OFF the VPS immediately.
#
# The lesson this script exists to fix: the previous hosting account
# (Liara) had automatic daily DB backups, but they lived inside the same
# account that got deleted when it wasn't renewed — so the backups were
# gone too. A backup that lives only in the same billing relationship as
# the thing it protects is not a real backup. This script uploads to a
# REQUIRED primary remote and an OPTIONAL secondary remote on a
# completely different provider (e.g. a free Google Drive account) —
# configure both via rclone (`rclone config`, done once, credentials
# live in ~/.config/rclone/rclone.conf on the VPS, never in this repo).
#
# Run via cron (see deploy/RUNBOOK-VPS.md for the exact crontab line).
# Exits non-zero on any real failure so cron's own mail/monitoring
# catches it — never silently swallow an error here.

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/rally}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
RCLONE_REMOTE_PRIMARY="${RCLONE_REMOTE_PRIMARY:?set RCLONE_REMOTE_PRIMARY, e.g. arvan:rally-backups — see deploy/RUNBOOK-VPS.md}"
RCLONE_REMOTE_SECONDARY="${RCLONE_REMOTE_SECONDARY:-}"

TIMESTAMP="$(date -u +%Y%m%d-%H%M%S)"
FILENAME="rally-${TIMESTAMP}.sql.gz"

mkdir -p "$BACKUP_DIR"
cd "$REPO_DIR"

echo "[backup] dumping database..."
docker compose exec -T postgres pg_dump -U rally rally | gzip -9 > "$BACKUP_DIR/$FILENAME"

SIZE="$(du -h "$BACKUP_DIR/$FILENAME" | cut -f1)"
echo "[backup] dumped $FILENAME ($SIZE)"

echo "[backup] uploading to primary remote: $RCLONE_REMOTE_PRIMARY"
rclone copy "$BACKUP_DIR/$FILENAME" "$RCLONE_REMOTE_PRIMARY/" --stats-one-line

if [ -n "$RCLONE_REMOTE_SECONDARY" ]; then
  echo "[backup] uploading to secondary remote: $RCLONE_REMOTE_SECONDARY"
  rclone copy "$BACKUP_DIR/$FILENAME" "$RCLONE_REMOTE_SECONDARY/" --stats-one-line
else
  echo "[backup] WARNING: no RCLONE_REMOTE_SECONDARY configured — this backup lives in only one place off-VPS. Strongly recommend adding a second, independent remote (see the runbook)."
fi

echo "[backup] pruning local copies older than 2 days (remote copies are the real retention)"
find "$BACKUP_DIR" -name 'rally-*.sql.gz' -mtime +2 -delete

echo "[backup] pruning remote backups older than ${RETENTION_DAYS} days"
rclone delete "$RCLONE_REMOTE_PRIMARY" --min-age "${RETENTION_DAYS}d" --include 'rally-*.sql.gz'
if [ -n "$RCLONE_REMOTE_SECONDARY" ]; then
  rclone delete "$RCLONE_REMOTE_SECONDARY" --min-age "${RETENTION_DAYS}d" --include 'rally-*.sql.gz'
fi

echo "[backup] done: $FILENAME"
