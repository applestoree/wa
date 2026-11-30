# Supabase migration inventory

Repository: `applestoree/wa`  
Branch: `main`

This directory is the migration history tracked by Git. The active Supabase project was **not modified** while preparing this inventory.

## Known database migration history

The following versions were observed in the connected project's migration history during a read-only audit. The first four SQL bodies were not present in the repository or in the recovered evidence.

| Version | Recorded migration name | Repository status |
|---|---|---|
| `20261130074249` | `create_api_requests_jsonb_table` | Missing SQL source |
| `20261130161719` | `create_whatsapp_public_backend_v1` | Missing SQL source |
| `20261130171420` | `whatsapp_backend_v1_status_reconciliation_and_idempotency` | Missing SQL source |
| `20261130195941` | `enable_public_crud_for_whatsapp_tables` | Missing SQL source |
| `20261130204533` | `enforce_read_only_whatsapp_tables` | Present: `20261130204533_enforce_read_only_whatsapp_tables.sql` |

## Interactive Schema v1.0 — SQL source recovered

The two Interactive Schema v1.0 tables were applied directly to the connected `apple-trx` project after explicit approval. Their final live definitions were inspected and captured in:

- `20261201010000_create_whatsapp_interactive_schema_v1.sql`

This file creates:

- `public.whatsapp_interactive_presets`
- `public.whatsapp_message_interactions`

It includes the verified columns, constraints, indexes, RLS policies, and the explicit `anon`/`authenticated` CRUD grants. The second table depends on the pre-existing `public.whatsapp_messages` table.

**Migration tracking note:** the schema was applied through direct SQL before this repository file was committed. This commit records the SQL source in Git; it does not retroactively create a Supabase migration-history entry and does not apply the SQL again to the active project. Do not run this file against the already-provisioned `apple-trx` database as a fresh migration without first reconciling its migration history.

The migration does not modify existing tables, Edge Functions, or Realtime publication membership.

## Important: do not fabricate migration history

The four missing SQL bodies have **not** been recreated from their names. A migration filename and a migration-history record do not provide enough information to reproduce the exact DDL, constraints, indexes, triggers, policies, grants, or function definitions.

Do not create empty placeholder SQL files for these versions. Empty placeholders could be recorded as successfully applied while silently omitting schema changes.

Do not rename the existing migration or alter its timestamp. Do not run `supabase db push`, `supabase migration repair`, `supabase db reset`, or apply any migration against the active project as part of repository documentation work.

## Current tracked migration

`20261130204533_enforce_read_only_whatsapp_tables.sql`:

- Enables RLS on `public.whatsapp_contact`, `public.whatsapp_messages`, and `public.whatsapp_message_status_events`.
- Removes the named broad `public_all_access_*` policies.
- Creates SELECT policies for `anon` and `authenticated`.
- Revokes table privileges from `public`, `anon`, and `authenticated`, then grants SELECT to `anon` and `authenticated`.
- Does not revoke privileged server-side access used by Edge Functions.

This is a **forward security migration**, not a bootstrap migration. It assumes the three tables already exist. It cannot initialize a blank Supabase project by itself.

## Requirements before claiming full reconstruction

Recover and review the exact SQL bodies for the four missing versions from a trusted source (original repository history, a verified backup, or an exported schema/migration archive). Then:

1. Add each original file with its original version prefix and exact SQL.
2. Compare the resulting ordered migration set with the authoritative migration history.
3. Review dependencies between tables, indexes, constraints, triggers, policies, functions, grants, and publication membership.
4. Test the complete sequence against a disposable local database or isolated development project.
5. Verify Edge Function dependencies and required secrets using the documentation in [Supabase reconstruction guide](../../docs/SUPABASE_RECONSTRUCTION.md).
6. Only then label the repository a complete, reproducible bootstrap source.

Until those steps are complete, this repository is **partially reconstructable**: Edge Function source is tracked, but the full database bootstrap history is not.

## Safety

The migration files in Git are source artifacts only. Committing a migration does not apply it to any Supabase project. Any future application to a live project requires a separate, explicit approval.
