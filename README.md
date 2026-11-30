# Organizer.co

A mobile-first app (iOS, Android, web) where colleagues across a company post, find and join social activities: pikado, table tennis, food and breaks. Built from the product and technical specification.

The app includes organization onboarding, activity discovery and hosting, groups, chat, Inbox, moderation, and administration. See the [app flows guide](docs/user-roles-and-flows.md) for role permissions, screen entry points, and a local walkthrough.

## What's inside

```
apps/mobile            Expo (React Native) app for iOS, Android and web
packages/ui            Design system: tokens (anthracite/beige), Tailwind preset, components
packages/i18n          Translation catalogues (en, sr-Latn) + completeness check
packages/schemas       Activity type definitions (single source of truth) + Zod schemas
supabase/migrations    Postgres schema, RLS policies, RPC functions, cron, storage
supabase/seed          Seed data per environment
supabase/tests         pgTAP tests (tenant isolation, roles, capacity, chat, moderation)
supabase/functions     Edge Functions: chat-link-preview, send-invite, send-notification, verify-domain
infra/terraform        Supabase projects for dev / stg / prod
.github/workflows      CI, deploy-dev, deploy-stg, deploy-prod, nightly drift check
scripts                Seed runner, demo users, reference seed generator
```

| Layer | Choice |
| --- | --- |
| App | Expo SDK 58, React Native 0.88, Expo Router, TypeScript (strict) |
| Styling | NativeWind 4 (Tailwind) with shadcn-style tokens and React Native Reusables patterns |
| Data | Supabase: Postgres + RLS, Auth, Realtime, Storage, Edge Functions, pg_cron |
| State and forms | TanStack Query, Zustand, React Hook Form + Zod |
| i18n | i18next + ICU messages; English and Serbian (Latin) |
| Monitoring | Sentry (crashes, performance, in-app bug reports) |
| Delivery | GitHub Actions, Terraform, EAS Build / Update / Hosting |

## Local development

Prerequisites: Node 26 LTS (`nvm install` and `nvm use`), the pnpm version pinned in `package.json`, Docker, the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), and `psql`.

```bash
pnpm install

# 1. Start Supabase locally and build the database from the migrations.
#    `db reset` also loads reference data (plans, activity types).
supabase start
supabase db reset

# 2. Demo sign-in accounts (local and dev only).
pnpm seed local

# 3. Point the app at local Supabase: copy .env.example to apps/mobile/.env.local and
#    paste the anon key printed by `supabase status`.
cp .env.example apps/mobile/.env.local

# 4. Run the app (press i for iOS, a for Android, w for web).
pnpm dev
```

Demo accounts (local): `ana@demo.organizer.test`, `marko@…`, `jelena@…`, `nikola@…`, `milica@…`, `stefan@…`; password `Organizer-local-demo1`. Sign-in links sent locally appear in Mailpit at http://localhost:54324.

### Browser push notifications

The web app offers an opt-in under Settings in browsers that support Web Push on HTTPS or localhost. Push delivery honors the recipient's push preferences. Chat messages can send a push that opens the conversation on web. Unread messages appear on the Chats badge. When a join event updates an existing grouped notification, the app refreshes the inbox through Realtime. The push dispatcher runs on new notification rows.

Each app instance uses one active account. Switching accounts removes the outgoing account's push registration on that instance. On web, enable browser notifications again in Settings after switching. A supported native build registers for the newly active account when notification permission is granted. Messages for saved accounts are available when you switch to those accounts.

To check hosted web push, enable it for the recipient in Settings and publish a new activity to a group they belong to from another account. Check `send-notification` and the database webhook response for the delivery result. A response with zero sends can mean the recipient has no registered subscription. An ordinary dev deploy applies migrations incrementally and refreshes the webhook configuration.

Generate a VAPID key pair with `npx web-push@3.6.7 generate-vapid-keys`. In each GitHub environment, set `WEB_PUSH_PUBLIC_KEY` and `WEB_PUSH_SUBJECT` as variables and `WEB_PUSH_PRIVATE_KEY` as a secret. Use a `mailto:` address or an HTTPS contact URL for the subject. The deploy workflow publishes the public key with the web build and configures the notification Edge Function. Keep the pair stable so existing browser subscriptions keep working.

For local browser testing, start Supabase, apply the repository migrations and configure `apps/mobile/.env.local` with the standard local API URL and anon key as above. From the repo root, run:

```bash
node scripts/setup-local-push.mjs
supabase functions serve --env-file supabase/functions/.env.local-push
```

Keep the Edge Functions serving and restart Expo so the web app picks up the public key. Open the app on localhost, sign in and enable browser notifications in Settings. From another account, trigger a notification such as a new activity published to a group the recipient belongs to. To test chat push, send a message from another account while the recipient is outside the conversation and the chat is unmuted. Browser delivery requires access to the browser's push provider.

The script keeps local keys in the ignored `supabase/functions/.env.local-push` file and writes the webhook configuration to local Vault. Rerun it after a database reset to restore Vault using the same keys. It uses the API port from the app environment and assumes the database port is one higher. Pass the database port as the script's first argument to override it. The dispatcher uses Docker Desktop's `host.docker.internal` hostname.

### Native push

Use a signed native build with remote notifications enabled. Expo Go does not register for remote push. For an iOS build, enable the push capability and configure an APNs key in EAS. For Android, set `GOOGLE_SERVICES_FILE` to the Firebase config file for the build's application ID and configure matching FCM v1 credentials in EAS. Rebuild after changing native credentials or configuration. See [Expo push setup](https://docs.expo.dev/push-notifications/push-notifications-setup/).

Run the local webhook setup while the app environment points at loopback. Then use a Supabase URL the device can reach, such as the development host’s LAN address. After signing in, allow notifications and verify a row for the signed-in user and platform in `public.push_tokens`. The same local webhook setup above dispatches native notifications. If Expo push security is enabled, pass `EXPO_ACCESS_TOKEN` to the Edge Function through its ignored env file.

### Everyday commands

| Command | What it does |
| --- | --- |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | All packages, via Turborepo |
| `pnpm db:test` | pgTAP database tests against local Supabase |
| `pnpm db:types` | Regenerate TypeScript types from the database |
| `pnpm i18n:check` | Fails if any language misses a key or has broken ICU syntax |
| `pnpm --filter @organizer/i18n sync` | Copy notification texts to the Edge Functions |
| `node scripts/generate-reference-seed.mjs` | Rebuild `00_reference.sql` after editing an activity type |

## Seed data

`scripts/seed.sh <local|dev|stg|prod>` runs on every deploy; every step is idempotent.

| File | Environments | Contents |
| --- | --- | --- |
| `00_reference.sql` | all | Plans (free active; pro and enterprise ready but inactive) and the five platform activity types. Generated from `packages/schemas/activity-types/*.json`. |

Local and dev also seed Auth demo accounts.

To add an activity type: add a JSON file in `packages/schemas/activity-types/`, add its texts to both languages in `packages/i18n/locales/*/activityTypes.json`, then run the generator. CI fails if any of these is missing.

## Reset the dev database

In GitHub Actions, run **Deploy dev** from `main` with `reset_dev_database` checked. This deletes dev application data, including groups, memberships, activities and messages. The workflow reapplies migrations and runs the regular dev seed. Ordinary pushes to `main` use incremental migrations.

## Environments and pipelines

Dev, staging and production are created and changed only by the pipelines.

| Workflow | Trigger | What it does |
| --- | --- | --- |
| `ci.yml` | Every pull request and push to main | Lint, types, unit tests, i18n check, Expo dependency compatibility, production bundle exports, migrations from scratch, `supabase db lint`, pgTAP tests, seed twice, Terraform validate, dependency audit, CodeQL |
| `deploy-dev.yml` | Merge to main | Terraform apply, migrations, Edge Functions + secrets, Vault secrets, seed with demo accounts, web deploy, OTA update |
| `deploy-stg.yml` | Tag `rc-*` | Same for staging (no demo accounts) |
| `deploy-prod.yml` | Tag `v*` + manual approval | Same for production, with a database backup first, plus store builds and submission |
| `infra-drift.yml` | Nightly | Terraform plan per environment; fails if anything was changed by hand |

Expo uses the native fingerprint as its OTA runtime version. When the fingerprint changes, build and distribute fresh Android and iOS binaries before expecting those devices to receive updates for the new runtime. This also applies to the first release after switching from app-version runtimes.

### One-time setup

1. Create a Supabase organization, an Expo account (EAS project), a Sentry project, and an S3-compatible bucket for Terraform state.
2. In GitHub, create the Environments `dev`, `stg` and `prod`. Set **required reviewers on `prod`**.
3. Add these to each Environment:

| Name | Type | Notes |
| --- | --- | --- |
| `SUPABASE_ACCESS_TOKEN`, `SUPABASE_ORG_ID` | secret | Supabase account token and organization id |
| `SUPABASE_DB_PASSWORD` | secret | Generated, per environment |
| `DATABASE_URL` | secret | Session pooler connection string (from the dashboard after the first Terraform run) |
| `SUPABASE_SERVICE_ROLE_KEY` | secret | dev only (demo users) |
| `DEMO_USER_PASSWORD` | secret | dev only |
| `NOTIFICATION_WEBHOOK_SECRET` | secret | Random string; shared by the database and the Edge Function |
| `EXPO_TOKEN`, `EXPO_PUSH_ACCESS_TOKEN` | secret | EAS builds and push sending |
| `SENTRY_AUTH_TOKEN` | secret | Source map upload |
| `TF_STATE_ACCESS_KEY_ID`, `TF_STATE_SECRET_ACCESS_KEY` | secret | Terraform state bucket |
| `GOOGLE_CLIENT_ID/SECRET`, `AZURE_CLIENT_ID/SECRET` | secret | Optional OAuth provider credentials |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | variable | Public values used in app builds |
| `SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `EAS_PROJECT_ID` | variable | |
| `TF_STATE_BUCKET`, `TF_STATE_REGION`, `TF_STATE_ENDPOINT` | variable | |

4. Replace the placeholder web domains (`organizer.co`, `dev.organizer.co`, `stg.organizer.co`) in `infra/terraform/envs/*.tfvars` once the domain is registered.

The first `deploy-dev` run creates the dev Supabase project; copy its session pooler URL into `DATABASE_URL` and re-run.

### Google sign-in

Configure Google for the target Supabase project before testing sign-in. Use the provider callback URL shown in Supabase Auth, typically `https://<project-ref>.supabase.co/auth/v1/callback`. The app's return URLs are managed in `infra/terraform/envs/*.tfvars`.

- **Google** — Create a Web application OAuth client in Google Auth Platform, register the Supabase callback as an authorized redirect URI, and set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the target GitHub Environment. [Supabase Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

Run the environment's regular deployment to apply the settings. Verify Google sign-in on web, iOS, and Android, including cancellation, retry, and return from an invite link. Also verify email code and magic-link sign-in.

### Account deletion

The deployment applies the account deletion migration and deploys the `delete-account` Edge Function. Test with a disposable account in **Settings → Delete account**, including a profile photo and a signed-in second device. Verify the active session is cleared, the other device cannot refresh its session, and the user and upload are gone from Supabase. Keep the organization's backup retention and manual erasure process documented alongside the privacy policy.

## Security model

- **Tenant isolation in the database.** Every table has RLS; helper functions (`is_active_member`, `has_org_role`, `has_tribe_role`, `can_view_activity`, …) are the single source of truth. CI fails if any table lacks RLS or policies, or any `SECURITY DEFINER` function has no pinned `search_path`.
- **State changes through RPC functions** (join with row locks so activities never overbook, decide requests, roles, cancel, moderation), each with explicit checks and audit logging.
- **Open by default, no gatekeepers:** any member creates tribes and posts activities without approval. Moderators act only on reported content.
- **Private details** (e.g. a home address) are visible only to hosts and people going, and are deleted after the event.
- Sessions on mobile are stored in the Keychain/Keystore. Anonymous users have no table access. Invite tokens are stored only as hashes.

Open follow-ups: HttpOnly cookie sessions for web (needs Expo Router API routes), certificate pinning, and the E2E suites (Maestro, Playwright) once feature screens exist.
