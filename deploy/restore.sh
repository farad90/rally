#!/usr/bin/env bash
# Rally — restore a backup produced by deploy/backup.sh.
#
# Usage:
#   deploy/restore.sh list                    # show available backups on the primary remote
#   deploy/restore.sh <filename> [--scratch]   # restore a specific backup
#   deploy/restore.sh latest [--scratch]       # restore the newest backup
#
# --scratch restores into a throwaway `rally_restore_check` database
# instead of the real `rally` database — ALWAYS use this for the
# periodic restore drill (see the runbook). Without --scratch this
# OVERWRITES the live database and requires typing the database name to
# confirm, on purpose — this is the one operation in this whole deploy
# setup that can genuinely destroy current data.

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/rally}"
RCLONE_REMOTE_PRIMARY="${RCLONE_REMOTE_PRIMARY:?set RCLONE_REMOTE_PRIMARY, e.g. arvan:rally-backups}"

cd "$REPO_DIR"
mkdir -p "$BACKUP_DIR"

ARG="${1:-}"
SCRATCH=false
if [ "${2:-}" = "--scratch" ]; then SCRATCH=true; fi

if [ "$ARG" = "list" ] || [ -z "$ARG" ]; then
  echo "Available backups on $RCLONE_REMOTE_PRIMARY:"
  rclone lsf "$RCLONE_REMOTE_PRIMARY" --include 'rally-*.sql.gz' | sort
  exit 0
fi

if [ "$ARG" = "latest" ]; then
  FILENAME="$(rclone lsf "$RCLONE_REMOTE_PRIMARY" --include 'rally-*.sql.gz' | sort | tail -n1)"
  if [ -z "$FILENAME" ]; then
    echo "No backups found on $RCLONE_REMOTE_PRIMARY" >&2
    exit 1
  fi
else
  FILENAME="$ARG"
fi

echo "[restore] downloading $FILENAME..."
rclone copy "$RCLONE_REMOTE_PRIMARY/$FILENAME" "$BACKUP_DIR/" --stats-one-line
LOCAL_FILE="$BACKUP_DIR/$FILENAME"

if [ "$SCRATCH" = true ]; then
  echo "[restore] restoring into scratch database rally_restore_check (real 'rally' DB untouched)"
  docker compose exec -T postgres psql -U rally -d postgres -c "DROP DATABASE IF EXISTS rally_restore_check;"
  docker compose exec -T postgres psql -U rally -d postgres -c "CREATE DATABASE rally_restore_check;"
  gunzip -c "$LOCAL_FILE" | docker compose exec -T postgres psql -U rally -d rally_restore_check
  echo "[restore] done. Spot-check row counts, e.g.:"
  echo '  docker compose exec postgres psql -U rally -d rally_restore_check -c "select count(*) from \"User\";"'
  echo "[restore] drop it when you're satisfied: docker compose exec postgres psql -U rally -d postgres -c 'DROP DATABASE rally_restore_check;'"
else
  echo "This will OVERWRITE the live 'rally' database with $FILENAME."
  read -r -p "Type the database name (rally) to confirm: " CONFIRM
  if [ "$CONFIRM" != "rally" ]; then
    echo "Aborted — confirmation did not match." >&2
    exit 1
  fi
  echo "[restore] restoring into the live database..."
  gunzip -c "$LOCAL_FILE" | docker compose exec -T postgres psql -U rally -d rally
  echo "[restore] done."
fi
