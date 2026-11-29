---
name: database-changes
description: Make and ship Supabase database changes for Organizer.co — new migrations, RLS policies, RPC functions, seeds, activity types, regenerating types, pgTAP tests, and how a change flows local → dev → stg → prod. Use when changing the schema, policies, seed data or Edge Functions, or when inspecting a remote database.
---

# Database changes

## Golden rules

- Schema lives only in `supabase/migrations/*.sql`, applied in filename order. **Never edit a migration that has reached any remote env** — add a new one.
- Every table needs RLS + policies; every `SECURITY DEFINER` function needs `set search_path`. CI fails otherwise.
- Use existing RPCs for transactional operations such as joining, role decisions and moderation. Other client writes use the relevant table policies and triggers.
- Remote databases are changed by the pipeline (`supabase db push`), not by the SQL editor. Read-only queries in the dashboard SQL editor are fine.

## Workflow

```bash
supabase migration new add_something          # creates supabase/migrations/<timestamp>_add_something.sql
# write SQL (tables, RLS, policies, grants)
supabase db reset                              # rebuild local from scratch: proves migrations apply cleanly
# re-seed demo data (see local-dev skill)
pnpm db:test                                   # pgTAP tests in supabase/tests
pnpm db:types                                  # regenerate packages/schemas/src/database.types.ts
pnpm typecheck && pnpm test
```
Add/extend a pgTAP test in `supabase/tests/` for new policies (tenant isolation, roles).

Ship: PR → CI (migrations from scratch, `supabase db lint`, pgTAP, seed twice) → merge to `main` (dev) → `rc-*` tag (stg) → `v*` tag (prod, backup + approval). See `deploy`.

## Seeds

| File | Envs | Rule |
|---|---|---|
| `00_reference.sql` | all | **Generated** — edit `packages/schemas/activity-types/*.json` then `node scripts/generate-reference-seed.mjs` |
| `scripts/create-demo-users.mjs` | local, dev | Called by `scripts/seed.sh` to seed Auth demo users |

Standalone groups and any changes to the retired pilot setup are handled by migrations.

All seeds must be idempotent (they run on every deploy, and CI runs them twice).

Adding an activity type: JSON in `packages/schemas/activity-types/`, texts in both `packages/i18n/locales/{en,sr-Latn}/activityTypes.json`, run the generator, `pnpm i18n:check`.

## Edge Functions

See `supabase/functions/` and the function settings in `supabase/config.toml`. Serve locally with `supabase functions serve`. The deploy workflow sets hosted runtime secrets. Sync shared notification texts with `pnpm i18n:sync`.

## Inspecting a remote database (read-only)

- Dashboard → SQL Editor (dev: https://supabase.com/dashboard/project/uqcpljxewyzjrcbxauyz/sql/new).
- Useful checks:
  - `select count(*) from information_schema.tables where table_schema='public';` (0 = never deployed)
  - `select version, name from supabase_migrations.schema_migrations order by version;` (missing schema = no migrations ever pushed)
  - `select email, last_sign_in_at from auth.users;`
- CLI: `supabase link --project-ref <ref>` then `supabase migration list --linked`, `supabase db diff --linked`.

Any write to stg/prod outside the pipeline needs explicit user approval and a backup (`supabase db dump --linked`).
