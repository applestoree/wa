-- Interactive Schema v1.0
-- Reconstructs the two interactive messaging tables already created in apple-trx.
-- Depends on public.whatsapp_messages from the existing WhatsApp backend schema.
-- This migration does not alter existing WhatsApp tables, Edge Functions, or Realtime publication.

begin;

create table public.whatsapp_interactive_presets (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  interactive_type text not null,
  payload jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint whatsapp_interactive_presets_name_key unique (name),
  constraint whatsapp_interactive_presets_name_nonempty
    check (length(btrim(name)) > 0),
  constraint whatsapp_interactive_presets_interactive_type_check
    check (interactive_type in ('button', 'list', 'product', 'product_list', 'flow')),
  constraint whatsapp_interactive_presets_payload_object_check
    check (jsonb_typeof(payload) = 'object')
);

create index whatsapp_interactive_presets_interactive_type_idx
  on public.whatsapp_interactive_presets using btree (interactive_type);

create index whatsapp_interactive_presets_is_active_idx
  on public.whatsapp_interactive_presets using btree (is_active);

create table public.whatsapp_message_interactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null,
  context_message_id uuid,
  interaction_type text not null,
  selected_id text,
  selected_title text,
  selected_description text,
  flow_name text,
  response_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),

  constraint whatsapp_message_interactions_message_id_key unique (message_id),
  constraint whatsapp_message_interactions_message_id_fkey
    foreign key (message_id)
    references public.whatsapp_messages(id)
    on delete cascade,
  constraint whatsapp_message_interactions_context_message_id_fkey
    foreign key (context_message_id)
    references public.whatsapp_messages(id)
    on delete set null,
  constraint whatsapp_message_interactions_interaction_type_check
    check (interaction_type in ('button_reply', 'list_reply', 'nfm_reply')),
  constraint whatsapp_message_interactions_response_data_object_check
    check (jsonb_typeof(response_data) = 'object')
);

create index whatsapp_message_interactions_context_message_id_idx
  on public.whatsapp_message_interactions using btree (context_message_id);

create index whatsapp_message_interactions_interaction_type_idx
  on public.whatsapp_message_interactions using btree (interaction_type);

create index whatsapp_message_interactions_created_at_idx
  on public.whatsapp_message_interactions using btree (created_at desc);

alter table public.whatsapp_interactive_presets enable row level security;
alter table public.whatsapp_message_interactions enable row level security;

create policy "Public CRUD access for whatsapp_interactive_presets"
  on public.whatsapp_interactive_presets
  for all
  to anon, authenticated
  using (true)
  with check (true);

create policy "Public CRUD access for whatsapp_message_interactions"
  on public.whatsapp_message_interactions
  for all
  to anon, authenticated
  using (true)
  with check (true);

-- Limit direct Data API table privileges to CRUD only.
revoke all privileges on table
  public.whatsapp_interactive_presets,
  public.whatsapp_message_interactions
from public, anon, authenticated;

grant select, insert, update, delete on table
  public.whatsapp_interactive_presets,
  public.whatsapp_message_interactions
to anon, authenticated;

commit;
