---
name: deploy
description: Deploy Organizer.co to dev, staging or production — what triggers each pipeline, what _deploy.yml does step by step, first-time setup of an environment (GitHub secrets, Terraform/R2, Supabase project adoption), releasing with rc-/v tags, diagnosing failed runs, manual fallback commands and rollback. Use for any deploy, release, pipeline failure, Terraform, or "set up stg/prod" request.
---

# Deploying dev / stg / prod

Remote environments change **only through the pipeline** (`.github/workflows/_deploy.yml`). Hand edits in the Supabase dashboard are reported by the nightly drift check and overwritten by the next `terraform apply`.

## Triggers

| Env | How | Notes |
|---|---|---|
| dev | push/merge to `main`, or Actions → "Deploy dev" → Run workflow | Seeds demo data |
| stg | `git tag rc-1.2.0-1 && git push origin rc-1.2.0-1` (or manual dispatch) | No demo data |
| prod | `git tag v1.2.0 && git push origin v1.2.0` | Waits for reviewer approval on the `prod` GitHub Environment; DB backup first; store builds |

Tags and pushes are outward-facing: confirm with the user before creating or pushing them.

## What one deploy does (`_deploy.yml`)

1. **Infrastructure** (`infra/terraform`): `terraform init` against R2 (`TF_STATE_*`), `workspace select -or-create <env>`, imports `existing_project_ref` on first run (dev), `terraform apply -var-file=envs/<env>.tfvars`. Outputs `project_ref`, `api_url`.
2. **Backend** uses the Terraform project ref for the production backup, incremental migrations and Edge Function deployment. It sets function secrets, including web push credentials when configured, refreshes the notification Vault entries and runs `scripts/seed.sh <env>`. The exact commands and required variables are in `.github/workflows/_deploy.yml`.
3. **Apps** (`apps/mobile`): `expo export --platform web` + `eas deploy` (alias dev/stg, or `--prod`) → `eas update --channel development|staging|production` → (prod) `eas build --platform all --profile production --auto-submit` → Sentry source maps if `SENTRY_AUTH_TOKEN` set.

A dev database reset is available through an explicit manual dispatch from `main` with `reset_dev_database` selected. It erases dev application data and then replays migrations and the regular seed. Ordinary dev deployments apply migrations incrementally.

## First-time setup of an environment

1. `gh auth login`, then `bash scripts/setup-github-env.sh <env>` — prompts for each secret (hidden input), generates `NOTIFICATION_WEBHOOK_SECRET` and (dev) `DEMO_USER_PASSWORD` (printed once — save it to the password manager).
2. Make sure the Environment also has: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_ORG_ID`, `SUPABASE_DB_PASSWORD`, `EXPO_TOKEN`, vars `TF_STATE_BUCKET=organizer-co-tfstate`, `TF_STATE_REGION=auto`, `TF_STATE_ENDPOINT=https://ac7a2ec7fa9c0dfddb5b07a3670d7e32.r2.cloudflarestorage.com`, `SENTRY_ORG`, `SENTRY_PROJECT`. Full list: `environments` skill.
3. **stg/prod chicken-and-egg**: the Supabase project doesn't exist until the first Terraform run, so `DATABASE_URL`, anon and service role keys can't be filled yet. Run the deploy once (Infrastructure job succeeds, backend may fail), then copy the session pooler URI + keys from the new project into the Environment and re-run.
4. prod: Settings → Environments → prod → **Required reviewers**.
5. Replace placeholder domains in `envs/*.tfvars` when the domain exists; add each web callback to `redirect_urls`.

To adopt an existing Supabase project instead of creating one, set `existing_project_ref` and `project_name` in its tfvars (as dev does).

## Running Terraform by hand (fallback / debugging)

```bash
cd infra/terraform
export SUPABASE_ACCESS_TOKEN=...            # never paste into chat; read from the password manager
export AWS_ACCESS_KEY_ID=... AWS_SECRET_ACCESS_KEY=...   # R2 token
export TF_VAR_organization_id=... TF_VAR_database_password=...
terraform init -backend-config="bucket=organizer-co-tfstate" -backend-config="region=auto" \
  -backend-config='endpoints={s3="https://ac7a2ec7fa9c0dfddb5b07a3670d7e32.r2.cloudflarestorage.com"}'
terraform workspace select -or-create dev
terraform plan  -var-file=envs/dev.tfvars   # always plan first; show the user before apply
terraform apply -var-file=envs/dev.tfvars
```
`supabase_project` has `prevent_destroy`; a plan that wants to replace it is a red flag — stop and ask.

## Backend by hand (when the pipeline can't run)

```bash
supabase link --project-ref <ref> --password "$SUPABASE_DB_PASSWORD"
supabase db push --linked --include-all --dry-run   # show pending migrations first
supabase db push --linked --include-all
supabase functions deploy --project-ref <ref>
DATABASE_URL=... SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... DEMO_USER_PASSWORD=... \
  bash scripts/seed.sh dev
```
Never run against prod by hand without a fresh `supabase db dump --linked` backup and explicit user approval. `seed.sh` refuses demo data on stg/prod by design.

## Diagnosing a failed run

- Actions → the run → failed job → expand the red step. Infrastructure failing in ~10s is almost always a missing/empty secret (`TF_STATE_*`, `SUPABASE_ACCESS_TOKEN`, `TF_VAR_*`).
- `Error: No valid credential sources` / 403 on R2 → R2 token missing or lacks write on the bucket.
- `supabase link` auth failure → wrong `SUPABASE_DB_PASSWORD`.
- `db push` conflict → a migration was edited after being applied, or remote has hand-made changes. Never edit applied migrations; add a new one.
- A demo-user seed failure should be traced to the Auth admin API error in the seed job. Check the project's password policy and the job's target configuration.
- `eas deploy`/`eas update` auth → `EXPO_TOKEN` invalid or missing access to `organizerco`.
- Drift check failing nightly → someone changed auth settings in the dashboard; move the change into `main.tf`/tfvars or re-apply.

## Rollback

- **App/web**: re-deploy the previous commit (re-run the earlier workflow run, or `eas update --channel <ch> --republish --group <previous group id>`).
- **Database**: migrations are forward-only. Write a new corrective migration. For prod data loss, restore from the run's `prod-db-backup-<sha>` artifact or Supabase point-in-time recovery (paid plan).
- **Terraform settings**: revert the tfvars/main.tf change and re-deploy.
