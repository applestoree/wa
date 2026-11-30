-- Enforce read-only direct Data API access for WhatsApp monitor tables.
-- Server-side Edge Functions using service_role retain their existing privileges.
-- This migration does not disable writes performed by privileged Edge Functions.

begin;

alter table public.whatsapp_contact enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.whatsapp_message_status_events enable row level security;

drop policy if exists public_all_access_whatsapp_contact on public.whatsapp_contact;
drop policy if exists public_all_access_whatsapp_messages on public.whatsapp_messages;
drop policy if exists public_all_access_whatsapp_message_status_events on public.whatsapp_message_status_events;

drop policy if exists whatsapp_contact_read_only_select on public.whatsapp_contact;
drop policy if exists whatsapp_messages_read_only_select on public.whatsapp_messages;
drop policy if exists whatsapp_message_status_events_read_only_select on public.whatsapp_message_status_events;

create policy whatsapp_contact_read_only_select
  on public.whatsapp_contact
  for select
  to anon, authenticated
  using (true);

create policy whatsapp_messages_read_only_select
  on public.whatsapp_messages
  for select
  to anon, authenticated
  using (true);

create policy whatsapp_message_status_events_read_only_select
  on public.whatsapp_message_status_events
  for select
  to anon, authenticated
  using (true);

revoke all privileges on table
  public.whatsapp_contact,
  public.whatsapp_messages,
  public.whatsapp_message_status_events
from public, anon, authenticated;

grant select on table
  public.whatsapp_contact,
  public.whatsapp_messages,
  public.whatsapp_message_status_events
to anon, authenticated;

commit;
