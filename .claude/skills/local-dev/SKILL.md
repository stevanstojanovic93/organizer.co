---
name: local-dev
description: Run Organizer.co locally — start Docker + local Supabase, migrate and seed, point the Expo app at it, log in with demo accounts via Mailpit email codes or links, reset the DB, switch between local and remote dev, and fix common local failures. Use when asked to run, start, reset, log in to, or debug the app locally.
---

# Local development

Login details for humans live in `LOCAL_LOGIN.txt` at the repo root (gitignored).

## Prerequisites (one time)

- Node from `.nvmrc` (`nvm install` and `nvm use`) and pnpm from `package.json`
- Docker Desktop (`open -a Docker`)
- Supabase CLI: `brew install supabase/tap/supabase` (v3+)
- `psql` (Homebrew `libpq` / `postgresql`)
- `pnpm install` at the repo root

## Start everything

```bash
open -a Docker                       # wait until `docker info` succeeds
supabase start                       # starts local services
pnpm seed local                      # reference data and demo Auth users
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

1. Open http://localhost:8081/sign-in and request a sign-in email for a demo account.
2. Open Mailpit at http://localhost:54324. Enter the code in Organizer or open the link in the same browser context that requested it.

Demo users: `ana|marko|jelena|nikola|milica|stefan@demo.organizer.test`, password `Organizer-local-demo1` (API use only).

Programmatic login (for testing/automation): fetch the newest message from Mailpit and open its link:
```bash
ID=$(curl -s http://127.0.0.1:54324/api/v1/messages | python3 -c 'import json,sys;print(json.load(sys.stdin)["messages"][0]["ID"])')
curl -s http://127.0.0.1:54324/api/v1/message/$ID | python3 -c 'import json,sys,re;d=json.load(sys.stdin);print(re.findall(r"http://127.0.0.1:54321/auth/v1/verify[^\s\"<>]+",d["HTML"]+d["Text"])[0].replace("&amp;","&"))'
```
Open the printed URL in the same browser profile that requested the link (PKCE code verifier lives in that browser's storage).

Test organization invitations with two addresses. A confirmed account receives an Inbox notification and can receive push. A fresh address receives the invitation email in Mailpit. Open its button in a signed-out browser and check that the session and membership are active. The callback reads session tokens from the fragment and the invitation route from the `next` query parameter. [Organization invitation flow](../../../docs/user-roles-and-flows.md#organization-invitations)

After changing `[auth]` in `supabase/config.toml` (e.g. redirect URLs) run `supabase stop && supabase start`; data is kept.

## Reset

```bash
supabase db reset                    # drops local data, reapplies migrations and reference seed
pnpm seed local                      # restore demo Auth users
```

## Switch app between local and remote dev

- Local: `apps/mobile/.env.local` (as above).
- Remote dev uses the dev Supabase URL and public key in `apps/mobile/.env.local`. Restart `pnpm dev` after changing them because Expo inlines the public values at bundle time.
- Google sign-in requires OAuth credentials. For local Supabase, register `http://127.0.0.1:54321/auth/v1/callback` in the Google web client, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the ignored `supabase/.env`, and enable `[auth.external.google]` before starting Supabase. See [provider setup](../../../README.md#google-sign-in).
- Hosted sign-in emails go to real inboxes. Links need the redirect URL in the hosted Supabase allow-list. See the environment's Terraform configuration.

## Everyday checks

`pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm db:test` (pgTAP, needs local Supabase), `pnpm i18n:check`, `pnpm db:types` after schema changes.

## Troubleshooting (seen before)

| Symptom | Cause / fix |
|---|---|
| `inbucket in supabase/config.toml is no longer supported` | CLI v3 renamed it: section must be `[local_smtp]` (already fixed in repo) |
| `Cannot connect to the Docker daemon` | Start Docker Desktop and wait |
| `pnpm seed local` fails creating demo users | Read the Auth admin API error from the seed command and confirm the local stack and target configuration |
| `weak_password` from auth admin API | Password policy in `config.toml` (`lower_upper_letters_digits`, min 12) |
| Magic link opens an unexpected hostname | Check the requested callback against the site URL and redirect allow-list in local Supabase config or hosted Terraform config |
| Logged in but nothing loads | Check `EXPO_PUBLIC_SUPABASE_URL`, then confirm the expected memberships and data for the signed-in account |
| Port 54321–54324 in use | `supabase stop` (or `supabase stop --all`) then start again |
| `Missing environment variable EXPO_PUBLIC_SUPABASE_URL` | `apps/mobile/.env.local` missing; copy `.env.example` and fill the anon key |

Stop everything: `supabase stop` (data kept in Docker volume); `supabase stop --no-backup` wipes it.
