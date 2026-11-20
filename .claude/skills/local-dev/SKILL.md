---
name: local-dev
description: Run Organizer.co locally — start Docker + local Supabase, migrate and seed, point the Expo app at it, log in with demo accounts via Mailpit magic links, reset the DB, switch between local and remote dev, and fix common local failures. Use when asked to run, start, reset, log in to, or debug the app on this machine.
---

# Local development

Login details for humans live in `LOCAL_LOGIN.txt` at the repo root (gitignored).

## Prerequisites (one time)

- Node 22 (`nvm use`; `.nvmrc`), pnpm 10 (`corepack enable`)
- Docker Desktop (`open -a Docker`)
- Supabase CLI: `brew install supabase/tap/supabase` (v3+)
- `psql` (Homebrew `libpq` / `postgresql`)
- `pnpm install` at the repo root

## Start everything

```bash
open -a Docker                       # wait until `docker info` succeeds
supabase start                       # first run applies all migrations + 00/10 seeds
SUPABASE_URL=http://127.0.0.1:54321 \
SUPABASE_SERVICE_ROLE_KEY=$(supabase status -o json | python3 -c 'import json,sys;print(json.load(sys.stdin)["SERVICE_ROLE_KEY"])') \
pnpm seed local                      # demo users, tribes, activities, chat
pnpm dev                             # Expo: w = web (localhost:8081), i = iOS, a = Android
```

`apps/mobile/.env.local` must contain:
```
EXPO_PUBLIC_APP_ENV=local
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
EXPO_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY from `supabase status -o json`>
```
The local anon key is the same on every machine (Supabase demo JWT), so it is safe to keep.

## Log in

The app only has magic-link sign-in (no password field).
1. http://localhost:8081/sign-in → enter a demo email → "Email me a sign-in link".
2. Open Mailpit http://localhost:54324 → "Your sign-in link" → click.

Demo users: `ana|marko|jelena|nikola|milica|stefan@demo.organizer.test`, password `Organizer-local-demo1` (API use only).

Programmatic login (for testing/automation): fetch the newest message from Mailpit and open its link:
```bash
ID=$(curl -s http://127.0.0.1:54324/api/v1/messages | python3 -c 'import json,sys;print(json.load(sys.stdin)["messages"][0]["ID"])')
curl -s http://127.0.0.1:54324/api/v1/message/$ID | python3 -c 'import json,sys,re;d=json.load(sys.stdin);print(re.findall(r"http://127.0.0.1:54321/auth/v1/verify[^\s\"<>]+",d["HTML"]+d["Text"])[0].replace("&amp;","&"))'
```
Open the printed URL in the same browser profile that requested the link (PKCE code verifier lives in that browser's storage).

Invitation emails (Administration → Invitations → "Email the invitation") also land in Mailpit. Their link signs the person in through `/auth-callback#access_token=...&next=/invite/<token>` (server-sent links use the implicit flow, handled in `auth-callback.tsx`). Supabase allows one email per address per 60 seconds.

After changing `[auth]` in `supabase/config.toml` (e.g. redirect URLs) run `supabase stop && supabase start`; data is kept.

## Reset

```bash
supabase db reset                    # drops local DB, re-applies migrations + 00/10 seeds
# then re-run the `pnpm seed local` line above
```

## Switch app between local and remote dev

- Local: `apps/mobile/.env.local` (as above).
- Remote dev: `cp apps/mobile/.env.local.remote apps/mobile/.env.local`, then restart `pnpm dev` (EXPO_PUBLIC_* values are inlined at bundle time; Expo usually reloads on .env change, restart if not).
- Remote dev only works once its database has been deployed (see `deploy`). Magic links there go to real inboxes and need the redirect URL in Supabase's allow-list.

## Everyday checks

`pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm db:test` (pgTAP, needs local Supabase), `pnpm i18n:check`, `pnpm db:types` after schema changes.

## Troubleshooting (seen before)

| Symptom | Cause / fix |
|---|---|
| `inbucket in supabase/config.toml is no longer supported` | CLI v3 renamed it: section must be `[local_smtp]` (already fixed in repo) |
| `Cannot connect to the Docker daemon` | Start Docker Desktop and wait |
| `pnpm seed local` → "Demo users missing" | Demo user creation failed. Run `node scripts/create-demo-users.mjs` with the same env vars and read the error. Passwords must have lower+upper+digit, ≥12 chars |
| `weak_password` from auth admin API | Password policy in `config.toml` (`lower_upper_letters_digits`, min 12) |
| Magic link opens `localhost:3000` | Redirect URL not in the auth allow-list → Supabase falls back to Site URL. Locally see `additional_redirect_urls` in `config.toml`; remotely see `deploy` |
| Logged in but nothing loads | App pointed at a remote project with an empty DB; check `EXPO_PUBLIC_SUPABASE_URL` |
| Port 54321–54324 in use | `supabase stop` (or `supabase stop --all`) then start again |
| `Missing environment variable EXPO_PUBLIC_SUPABASE_URL` | `apps/mobile/.env.local` missing; copy `.env.example` and fill the anon key |

Stop everything: `supabase stop` (data kept in Docker volume); `supabase stop --no-backup` wipes it.
