#!/bin/zsh
# ─────────────────────────────────────────────────────────────
#  Career Line Coaching — Database Backup Script
#  Usage:
#    ./scripts/backup.sh                # backup SQLite to data/backups/
#    ./scripts/backup.sh pg             # dump PostgreSQL (requires DATABASE_URL in env)
#    ./scripts/backup.sh all            # both SQLite + JSON export
# ─────────────────────────────────────────────────────────────
set -e
SCRIPT_DIR="${0:A:h}"
ROOT="${SCRIPT_DIR}/.."
DATA_DIR="${ROOT}/data"
BACKUP_DIR="${DATA_DIR}/backups"
STAMP=$(date +"%Y-%m-%d_%H-%M-%S")
MODE="${1:-sqlite}"

mkdir -p "$BACKUP_DIR"
echo ""
echo "  Career Line Coaching — Backup   $(date)"
echo "  Mode: $MODE"
echo ""

# ── SQLite backup ─────────────────────────────────────────────
if [[ "$MODE" == "sqlite" || "$MODE" == "all" ]]; then
  SRC="${DATA_DIR}/school.db"
  if [[ -f "$SRC" ]]; then
    DEST="${BACKUP_DIR}/school-${STAMP}.db"
    cp "$SRC" "$DEST"
    echo "  ✅ SQLite backup: $DEST ($(du -sh $DEST | cut -f1))"
    # Keep only 30 most recent .db backups
    ls -t "${BACKUP_DIR}"/school-*.db 2>/dev/null | tail -n +31 | xargs rm -f 2>/dev/null && true
    echo "  ✅ Snapshots pruned (keeping 30 most recent)"
  else
    echo "  ⚠️  SQLite database not found at $SRC"
  fi
fi

# ── PostgreSQL dump ───────────────────────────────────────────
if [[ "$MODE" == "pg" || "$MODE" == "all" ]]; then
  if [[ -z "$DATABASE_URL" ]]; then
    echo "  ⚠️  DATABASE_URL not set — skipping PostgreSQL dump"
  else
    PG_DUMP_DEST="${BACKUP_DIR}/pg-${STAMP}.sql"
    if command -v pg_dump &>/dev/null; then
      pg_dump "$DATABASE_URL" --no-owner --no-acl --format=plain \
        --exclude-table=sessions > "$PG_DUMP_DEST" 2>&1
      echo "  ✅ PostgreSQL dump: $PG_DUMP_DEST ($(du -sh $PG_DUMP_DEST | cut -f1))"
      # Keep only 10 most recent pg dumps
      ls -t "${BACKUP_DIR}"/pg-*.sql 2>/dev/null | tail -n +11 | xargs rm -f 2>/dev/null && true
    else
      echo "  ⚠️  pg_dump not found. Install postgresql-client and retry."
      echo "       Mac:   brew install libpq && export PATH=/opt/homebrew/opt/libpq/bin:\$PATH"
      echo "       Linux: sudo apt install postgresql-client"
    fi
  fi
fi

echo ""
echo "  Backup complete. Files in: $BACKUP_DIR"
echo "  Store a copy in Google Drive, iCloud or another location."
echo ""
