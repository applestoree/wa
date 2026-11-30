# Supabase project assets

This folder contains Supabase CLI configuration, Edge Function source, and database migrations for `applestoree/wa`.

## Contents

- `config.toml` — tracked Edge Function JWT verification configuration.
- `functions/` — source for `whatsapp-webhook`, `whatsapp-messages`, and `whatsapp-api-request-mcp`.
- `migrations/` — tracked database migration SQL.

## Reconstruction status

The Edge Function sources are tracked. The migration directory is incomplete: four earlier migration SQL bodies recorded in the active project's migration history are not present. The only tracked migration is `20261130204533_enforce_read_only_whatsapp_tables.sql`, which assumes the three WhatsApp tables already exist.

Read [migration inventory](migrations/README.md) and [the reconstruction guide](../docs/SUPABASE_RECONSTRUCTION.md) before using these files to initialize any environment.

## Production safety

Adding or editing files here does not change a Supabase project. Do not deploy functions, apply migrations, modify secrets, or run schema changes against the active project without a separate explicit approval.
