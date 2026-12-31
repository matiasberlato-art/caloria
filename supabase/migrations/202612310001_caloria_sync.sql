begin;

create table public.caloria_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  goal integer not null default 2000 check (goal between 800 and 10000),
  version integer not null default 1 check (version > 0)
);

create table public.caloria_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  meals jsonb not null default '[]'::jsonb
    check (jsonb_typeof(meals) = 'array' and jsonb_array_length(meals) <= 100 and octet_length(meals::text) <= 250000),
  water integer not null default 0 check (water between 0 and 20),
  version integer not null default 1 check (version > 0),
  primary key (user_id, day)
);

alter table public.caloria_profiles enable row level security;
alter table public.caloria_days enable row level security;
revoke all on public.caloria_profiles, public.caloria_days from public, anon, authenticated;
grant select, insert, update, delete on public.caloria_profiles, public.caloria_days to authenticated;

create policy profiles_select on public.caloria_profiles for select to authenticated
  using ((select auth.uid()) = user_id);
create policy profiles_insert on public.caloria_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy profiles_update on public.caloria_profiles for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy profiles_delete on public.caloria_profiles for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy days_select on public.caloria_days for select to authenticated
  using ((select auth.uid()) = user_id);
create policy days_insert on public.caloria_days for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy days_update on public.caloria_days for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy days_delete on public.caloria_days for delete to authenticated
  using ((select auth.uid()) = user_id);

-- The browser uses version filters to reject stale writes from another device.
commit;
