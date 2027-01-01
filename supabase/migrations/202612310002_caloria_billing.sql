begin;

-- The browser cannot read or write billing records. Only the backend secret key can.
create table public.caloria_subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reference uuid not null unique,
  preapproval_id text unique check (preapproval_id ~ '^[a-zA-Z0-9_-]{1,100}$'),
  created_at timestamptz not null default now()
);
alter table public.caloria_subscriptions enable row level security;
revoke all on public.caloria_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on public.caloria_subscriptions to service_role;
-- Deliberately no client policies: users cannot forge payment status or mappings.

commit;
