#!/usr/bin/env bash
# Seeds a database with the data each environment needs.
#
#   scripts/seed.sh local   reference + pilot (+ owner) + demo data
#   scripts/seed.sh dev     reference + pilot (+ owner) + demo data
#   scripts/seed.sh stg     reference + pilot (+ owner)
#   scripts/seed.sh prod    reference + pilot (+ owner)
#
# Environment:
#   DATABASE_URL               Postgres connection string (local default: Supabase CLI database)
#   PILOT_OWNER_EMAIL          optional; makes this person owner of the TransPerfect org
#   SUPABASE_URL               needed for demo users (local/dev)
#   SUPABASE_SERVICE_ROLE_KEY  needed for demo users (local/dev)
#   DEMO_USER_PASSWORD         needed for demo users on dev
#
# Every step is idempotent, so the pipeline runs this on every deploy.

set -euo pipefail

APP_ENV="${1:-local}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SEED_DIR="$ROOT/supabase/seed"

case "$APP_ENV" in
  local) : "${DATABASE_URL:=postgresql://postgres:postgres@127.0.0.1:54322/postgres}" ;;
  dev|stg|prod) : "${DATABASE_URL:?DATABASE_URL is required for $APP_ENV}" ;;
  *) echo "Unknown environment: $APP_ENV (use local, dev, stg or prod)" >&2; exit 1 ;;
esac

PSQL=(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --quiet --no-psqlrc)

echo "Seeding $APP_ENV"

node "$ROOT/scripts/generate-reference-seed.mjs" --check

echo "- reference data (plans, activity types)"
"${PSQL[@]}" -f "$SEED_DIR/00_reference.sql"

echo "- pilot organization (TransPerfect + offices)"
"${PSQL[@]}" -f "$SEED_DIR/10_pilot_transperfect.sql"

echo "- pilot owner"
"${PSQL[@]}" -v owner_email="${PILOT_OWNER_EMAIL:-}" -f "$SEED_DIR/11_pilot_owner.sql"

if [[ "$APP_ENV" == "local" || "$APP_ENV" == "dev" ]]; then
  echo "- demo users and data"
  if [[ "$APP_ENV" == "local" && -z "${SUPABASE_SERVICE_ROLE_KEY:-}" ]]; then
    # Read local keys from the running Supabase CLI stack.
    eval "$(supabase status -o env | sed -n 's/^\(API_URL\|SERVICE_ROLE_KEY\)=/export \1=/p')"
    export SUPABASE_URL="${SUPABASE_URL:-$API_URL}" SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY"
  fi
  APP_ENV="$APP_ENV" node "$ROOT/scripts/create-demo-users.mjs"
  "${PSQL[@]}" -f "$SEED_DIR/90_dev_demo.sql"
fi

echo "Done."
