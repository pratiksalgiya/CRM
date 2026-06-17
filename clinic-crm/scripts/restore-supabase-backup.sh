#!/usr/bin/env bash
# Restore a Supabase "Download backups" SQL file into a NEW empty project.
#
# 1) Create a new project at https://database.new
# 2) New project → Connect → copy "Session pooler" URI (or direct if you use IPv6 / IPv4 add-on)
# 3) Database → Settings → reset DB password; substitute into the URI
# 4) Run (quote paths that contain @ or spaces):
#
#   export SUPABASE_DB_URL='postgresql://postgres.[REF]:[PASSWORD]@...pooler...:5432/postgres'
#   ./scripts/restore-supabase-backup.sh "/Users/psalgiya/Downloads/db_cluster-31-10-2025@19-33-57.backup"
#
# Supabase docs: https://supabase.com/docs/guides/platform/migrating-within-supabase/dashboard-restore
#
# Expect many "already exists" messages for auth/storage — that is normal for full dumps.
# If the script exits early, copy the last errors and ask Supabase support.

set -euo pipefail

if [[ -z "${SUPABASE_DB_URL:-}" ]]; then
  echo "Set SUPABASE_DB_URL to your NEW project's Postgres connection string (from Dashboard → Connect)."
  exit 1
fi

BACKUP="${1:?Usage: $0 /path/to/backup.backup}"

if [[ ! -f "$BACKUP" ]]; then
  echo "File not found: $BACKUP"
  exit 1
fi

echo "Restoring into database (this may take several minutes)..."
psql -d "$SUPABASE_DB_URL" -f "$BACKUP"
echo "Done. Update .env.local with the new project URL and API keys, then test the app."
