#!/usr/bin/env bash
# Fills in the GitHub Environment secrets and variables the deploy pipeline needs.
#
#   bash scripts/setup-github-env.sh dev
#
# Secrets are typed with hidden input and piped straight to `gh secret set`; nothing is
# written to disk or echoed. Press Enter on any prompt to leave that value unchanged.
# Requires: gh (logged in with `gh auth login`), openssl.

set -euo pipefail

ENV_NAME="${1:-dev}"
REPO="stevanstojanovic93/organizer.co"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT/apps/mobile/.env.local"
EAS_PROJECT_ID="4362e85d-af07-4b24-89ae-bf0f3b073263"

case "$ENV_NAME" in dev|stg|prod) ;; *) echo "Use dev, stg or prod" >&2; exit 1 ;; esac
gh auth status >/dev/null 2>&1 || { echo "Run 'gh auth login' first." >&2; exit 1; }

existing_secrets="$(gh secret list -R "$REPO" --env "$ENV_NAME" --json name -q '.[].name' || true)"
has_secret() { grep -qx "$1" <<<"$existing_secrets"; }

set_secret() { # name value
  printf '%s' "$2" | gh secret set "$1" -R "$REPO" --env "$ENV_NAME" >/dev/null
  echo "  ✓ secret $1"
}
set_var() { # name value [repo-level]
  if [ "${3:-}" = repo ]; then
    gh variable set "$1" -R "$REPO" --body "$2" >/dev/null; echo "  ✓ repo variable $1"
  else
    gh variable set "$1" -R "$REPO" --env "$ENV_NAME" --body "$2" >/dev/null; echo "  ✓ variable $1"
  fi
}
ask_secret() { # name hint
  local v
  if has_secret "$1"; then printf '%s (already set; Enter keeps it)\n  %s\n> ' "$1" "$2"
  else printf '%s\n  %s\n> ' "$1" "$2"; fi
  read -rs v; echo
  [ -n "$v" ] && set_secret "$1" "$v" || echo "  - $1 unchanged"
}
ask_var() { # name hint default
  local v
  printf '%s\n  %s\n  [%s] > ' "$1" "$2" "${3:-}"
  read -r v; v="${v:-${3:-}}"
  [ -n "$v" ] && set_var "$1" "$v" || echo "  - $1 skipped"
}
from_env_file() { [ -f "$ENV_FILE" ] && sed -n "s/^$1=//p" "$ENV_FILE" | head -1 || true; }

echo "== Secrets for '$ENV_NAME' (input hidden) =="
ask_secret TF_STATE_ACCESS_KEY_ID      "Cloudflare R2 API token: Access Key ID"
ask_secret TF_STATE_SECRET_ACCESS_KEY  "Cloudflare R2 API token: Secret Access Key"
ask_secret DATABASE_URL                "Supabase > Connect > Session pooler URI, with the DB password filled in"
ask_secret SUPABASE_SERVICE_ROLE_KEY   "Supabase > Settings > API keys > service_role (secret)"
ask_secret EXPO_PUSH_ACCESS_TOKEN      "expo.dev > Account settings > Access tokens (may be the same as EXPO_TOKEN)"
ask_secret SENTRY_AUTH_TOKEN           "Optional. Sentry > Settings > Auth tokens (source map upload)"

if ! has_secret NOTIFICATION_WEBHOOK_SECRET; then
  set_secret NOTIFICATION_WEBHOOK_SECRET "$(openssl rand -hex 32)"
fi
if [ "$ENV_NAME" = dev ] && ! has_secret DEMO_USER_PASSWORD; then
  pw="$(openssl rand -base64 18 | tr -d '/+=')"
  set_secret DEMO_USER_PASSWORD "$pw"
  echo "    Demo account password (save it, shown once): $pw"
fi

echo
echo "== Variables for '$ENV_NAME' =="
default_url=""; default_anon=""; default_dsn=""
if [ "$ENV_NAME" = dev ]; then
  default_url="$(from_env_file EXPO_PUBLIC_SUPABASE_URL)"
  default_anon="$(from_env_file EXPO_PUBLIC_SUPABASE_ANON_KEY)"
  default_dsn="$(from_env_file EXPO_PUBLIC_SENTRY_DSN)"
fi
set_var EAS_PROJECT_ID "$EAS_PROJECT_ID"
if [ -n "$default_anon" ]; then set_var SUPABASE_ANON_KEY "$default_anon"
else ask_var SUPABASE_ANON_KEY "Supabase > Settings > API keys > anon (public)" ""; fi
if [ -n "$default_dsn" ]; then set_var SENTRY_DSN "$default_dsn"
else ask_var SENTRY_DSN "Sentry project DSN" ""; fi
ask_var PILOT_OWNER_EMAIL "Email of the person who will own the TransPerfect org" ""

if [ "$ENV_NAME" = dev ]; then
  echo
  echo "== Repository variables (used by ci.yml) =="
  [ -n "$default_url" ]  && set_var SUPABASE_URL "$default_url" repo
  [ -n "$default_anon" ] && set_var SUPABASE_ANON_KEY "$default_anon" repo
  [ -n "$default_dsn" ]  && set_var SENTRY_DSN "$default_dsn" repo
  set_var EAS_PROJECT_ID "$EAS_PROJECT_ID" repo
fi

echo
echo "Done. Current '$ENV_NAME' secrets:"
gh secret list -R "$REPO" --env "$ENV_NAME"
