# Supabase reconstruction guide

## Purpose

Use this repository to document and prepare a Supabase environment for the WhatsApp application. GitHub is the source of truth for tracked application code and migration artifacts.

**Production safety boundary:** this guide was prepared without applying SQL, migrations, Edge Function deployments, configuration changes, or secret changes to the active Supabase project. A repository commit is not a deployment.

## Current reconstruction status

| Area | Repository state | Reconstructable? |
|---|---|---|
| Edge Function source | Three function sources are tracked and were verified byte-for-byte against the deployed source during the 2026-12-01 audit | Yes, source code |
| Edge Function config | `supabase/config.toml` tracks `verify_jwt = false` for all three functions | Yes, configuration intent |
| Database migrations | Only the final read-only migration is tracked; four earlier SQL bodies are missing | No, not from this repository alone |
| Database schema | Application requirement documentation describes key tables and columns, but is not a complete schema dump | Partial |
| Realtime publication | Audit confirmed the three WhatsApp tables were members of the publication | Not fully; publication DDL/settings are not captured in migrations |
| Secrets | Secret names can be documented; values must remain in the target project's secret store | Names only |
| Runtime data | Not exported and must not be committed | No; provision separately |

See [migration inventory](../supabase/migrations/README.md) for the exact missing versions and the tracked migration's scope.

## Database objects documented by the application

The application reads these public tables:

- `public.whatsapp_contact`
- `public.whatsapp_messages`
- `public.whatsapp_message_status_events`

The MCP Edge Function also reads `public.api_requests`.

The current application requirement file at the repository root contains a field-level description of the three WhatsApp tables. It is not a substitute for authoritative DDL: exact SQL types, defaults, nullability, constraints, indexes, triggers, grants, policies, and publication settings must be recovered and verified before a clean bootstrap can be claimed.

Known logical relationship:

- `whatsapp_messages.contact_id` references `whatsapp_contact.id`.
- Status events are associated with messages through `meta_message_id`; the requirement describes this as a logical relationship.

## Edge Functions

Tracked function directories:

- `supabase/functions/whatsapp-webhook`
- `supabase/functions/whatsapp-messages`
- `supabase/functions/whatsapp-api-request-mcp`

The source files are tracked in GitHub. On 2026-12-01, `supabase/functions/whatsapp-webhook/index.ts` was synchronized byte-for-byte with the active deployed `whatsapp-webhook` version 10 (`verify_jwt = false`). The other two function sources remain tracked as previously audited. A repository commit records source; it does not deploy or change the active functions.

All three functions are configured with `verify_jwt = false`. This is an observed compatibility setting, not a recommendation that public write-capable endpoints are safe. Review the function source and threat model before exposing a reconstructed environment.

## Secret inventory

The following names are referenced by the tracked Edge Function source. Configure values only in the target Supabase project's secret manager; never commit actual values.

| Secret / environment variable | Used by |
|---|---|
| `SUPABASE_URL` | Supabase client initialization |
| `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEYS` | Privileged server-side Supabase client |
| `WHATSAPP_VERIFY_TOKEN` | Meta webhook GET verification |
| `WHATSAPP_APP_SECRET` | Meta webhook signature validation |
| `WHATSAPP_ACCESS_TOKEN` | Meta Graph API requests |
| `WHATSAPP_PHONE_NUMBER_ID` | Optional webhook phone-number validation |

The Edge Functions must use server-side credentials only. Never place a service-role/secret key or WhatsApp access token in the browser application.

## Safe reconstruction workflow

1. Start from a new local Supabase environment or isolated disposable project. Do not experiment on production.
2. Recover the exact missing historical migration SQL bodies listed in the migration inventory.
3. Verify the ordered migration chain and all referenced database objects.
4. Apply migrations only to the isolated environment.
5. Compare the resulting schema, policies, grants, functions, triggers, indexes, and Realtime publication with an authoritative schema export.
6. Configure the secret names above with environment-specific values.
7. Deploy the three tracked Edge Functions to the isolated environment and verify their health/Meta webhook behavior.
8. Run frontend read tests, webhook tests, and Realtime subscription tests.
9. Review public endpoint exposure and the consequences of `verify_jwt = false` before any production rollout.
10. Keep production rollout as a separate change with explicit approval.

## What this guide does not do

- It does not apply or deploy anything.
- It does not contain credentials or production data.
- It does not recreate missing SQL from migration names.
- It does not claim that the current migration directory can initialize an empty database.
- It does not change the active Supabase project.

## Acceptance criteria for full reproducibility

- [ ] All five migration SQL files are present and ordered.
- [ ] Every migration body is verified against a trusted source.
- [ ] A clean isolated database can be built using the repository migration chain.
- [ ] Resulting schema and security objects match the intended baseline.
- [ ] Realtime publication membership is reproducible and tested.
- [ ] All three Edge Functions deploy and pass isolated tests.
- [ ] Required secrets are documented without exposing values.
- [ ] README and migration inventory describe the tested state accurately.
