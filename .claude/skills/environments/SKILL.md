---
name: environments
description: Map of where everything for Organizer.co lives across local, dev, staging and production — Supabase projects, Cloudflare R2 Terraform state, Expo/EAS, GitHub Environments and secrets, Sentry, URLs and config files. Use when asked where something is, which environment a change affects, what a secret/variable is for, or before touching any remote environment.
---

# Organizer.co environments: where everything lives

Four environments, one codebase. `EXPO_PUBLIC_APP_ENV` (`local | dev | stg | prod`) selects which one the app talks to.

| | local | dev | stg | prod |
|---|---|---|---|---|
| Supabase | Docker via `supabase start` | project `uqcpljxewyzjrcbxauyz` ("organizer.co", eu-west-1, adopted) | `organizer-co-stg` (eu-central-1) — created by first stg deploy | `organizer-co` (eu-central-1) — created by first prod deploy |
| API URL | `http://127.0.0.1:54321` | `https://uqcpljxewyzjrcbxauyz.supabase.co` | Terraform output `api_url` | Terraform output `api_url` |
| Web app | `http://localhost:8081` | EAS Hosting alias `dev` (planned domain `dev.organizer.co`) | EAS alias `stg` (`stg.organizer.co`) | EAS `--prod` (`organizer.co`) |
| App id / name | `co.organizer.app.local` "Organizer.co (Local)" | `.dev` "(Dev)" | `.stg` "(Staging)" | `co.organizer.app` |
| EAS update channel | – | `development` | `staging` | `production` |
| Deploy trigger | manual | push to `main` | tag `rc-*` | tag `v*` + reviewer approval |
| Demo data | yes | yes | never | never |

The domains in `infra/terraform/envs/*.tfvars` are placeholders until the domain is registered.

## Dashboards

- GitHub repo / Actions / Environments: https://github.com/stevanstojanovic93/organizer.co (Settings → Environments → `dev`, `stg`, `prod`)
- Supabase dev: https://supabase.com/dashboard/project/uqcpljxewyzjrcbxauyz (org "organizer", Free plan)
- Cloudflare R2 Terraform state bucket: https://dash.cloudflare.com/ac7a2ec7fa9c0dfddb5b07a3670d7e32/r2/default/buckets/organizer-co-tfstate
- Expo / EAS: https://expo.dev/accounts/organizerco/projects/organizer-co (project id `4362e85d-af07-4b24-89ae-bf0f3b073263`, owner `organizerco`)
- Sentry: org `organizerco`, project `organizer-mobile`
- Local: Studio http://localhost:54323, Mailpit (magic-link inbox) http://localhost:54324

## GitHub access for Claude (MCP)

`.mcp.json` registers the GitHub MCP server (`https://api.githubcopilot.com/mcp/`). It authenticates with the `GITHUB_PERSONAL_ACCESS_TOKEN` environment variable; no token is committed.

1. `gh auth login` (or create a fine-grained PAT for `stevanstojanovic93/organizer.co` with Contents, Pull requests, Issues, Actions: read/write).
2. Add to `~/.zshrc`: `export GITHUB_PERSONAL_ACCESS_TOKEN="$(gh auth token)"`, then open a new terminal / restart VS Code.
3. Start Claude Code in the repo and approve the project MCP server `github` when asked (or `/mcp`). `claude mcp list` should show it connected.

Prefer the MCP tools (or `gh`) over browser automation for PRs, checks and workflow runs.

## Code ↔ infrastructure map

| Path | Controls |
|---|---|
| `infra/terraform/main.tf` | Supabase project + auth settings (site URL, redirect allow-list, password policy, MFA, Google/Azure SSO, email rate limit) |
| `infra/terraform/envs/{dev,stg,prod}.tfvars` | Per-env region, site URL, redirect URLs, adopted project ref |
| `infra/terraform/versions.tf` | S3 backend → R2 bucket `organizer-co-tfstate`, key `organizer-co/supabase.tfstate`, one **workspace per env** |
| `supabase/migrations/` | Schema, RLS, RPC, cron, storage buckets (applied by `supabase db push`) |
| `supabase/seed/` + `scripts/seed.sh` | Reference data (all envs), TransPerfect pilot org (all), demo data (local/dev only) |
| `supabase/functions/` | Edge Functions `send-notification`, `verify-domain` |
| `supabase/config.toml` | **Local only** settings (ports, local auth). Does not affect remote projects |
| `apps/mobile/app.config.ts` | App ids, names, EAS project, Sentry plugin per env |
| `apps/mobile/eas.json` | Build profiles: development, preview, staging, production |
| `apps/mobile/.env.local` | Local app config (gitignored). `.env.local.remote` = backup pointing at remote dev |
| `.github/workflows/_deploy.yml` | The single deploy pipeline used by all three envs |
| `scripts/setup-github-env.sh <env>` | Interactive filler for GitHub Environment secrets/vars (needs `gh auth login`) |

## Secrets and variables (GitHub Environment, one set per env)

Secrets: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_ORG_ID`, `SUPABASE_DB_PASSWORD`, `DATABASE_URL` (session pooler URI incl. password), `SUPABASE_SERVICE_ROLE_KEY` (dev), `DEMO_USER_PASSWORD` (dev, generated once by the setup script), `NOTIFICATION_WEBHOOK_SECRET` (generated), `EXPO_TOKEN`, `EXPO_PUSH_ACCESS_TOKEN`, `SENTRY_AUTH_TOKEN` (optional), `TF_STATE_ACCESS_KEY_ID`, `TF_STATE_SECRET_ACCESS_KEY` (R2 API token), optional `GOOGLE_CLIENT_ID/SECRET`, `AZURE_CLIENT_ID/SECRET`.

Variables: `SUPABASE_ANON_KEY`, `SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `EAS_PROJECT_ID`, `TF_STATE_BUCKET`, `TF_STATE_REGION` (`auto`), `TF_STATE_ENDPOINT` (`https://ac7a2ec7fa9c0dfddb5b07a3670d7e32.r2.cloudflarestorage.com`), `PILOT_OWNER_EMAIL`.

Where to get each value:
- Supabase access token: supabase.com → Account → Access tokens. Org id: org settings URL.
- DB password / pooler URI: project → Connect → Session pooler.
- anon / service_role keys: project → Settings → API keys.
- R2 keys: Cloudflare → R2 → Manage API tokens (Object Read & Write on `organizer-co-tfstate`).
- Expo tokens: expo.dev → Account settings → Access tokens.

Never print secret values in chat or logs; refer to them by name.

## Status snapshot (2026-11-19 — re-check before relying on it)

- dev GitHub Environment has only `EXPO_TOKEN`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_ORG_ID` + vars `SENTRY_*`, `TF_STATE_*`. Missing R2 keys, `DATABASE_URL`, service role, anon key, etc. → Deploy dev fails in `terraform init` (Infrastructure job, ~11s).
- stg and prod GitHub Environments exist but are empty; their Supabase projects don't exist yet.
- Remote dev database is **empty** (no tables, no migrations, no users).
- Dev auth URL config was set by hand on 2026-11-19 (redirects from dev.tfvars, site URL `http://localhost:8081`); Terraform will reset site URL to `https://dev.organizer.co` on next apply.
- `gh` CLI is not authenticated on the dev machine.

Related skills: `local-dev`, `deploy`, `database-changes`.
