-- Print estimator: initial schema.
--
-- Every collection is a table of JSON records (id + data). The app validates
-- the shape, so new fields can be added without database changes while the
-- app matures.
--
-- Access: only members can read or write. The first account created in
-- Supabase Auth becomes the owner automatically. Anyone else who signs up
-- sees nothing until added to public.members.

-- Members and roles --------------------------------------------------------

create table if not exists public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now()
);

alter table public.members enable row level security;

drop policy if exists "read own membership" on public.members;
create policy "read own membership" on public.members
  for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.members to authenticated;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.user_id = (select auth.uid()) and m.role = 'owner'
  );
$$;

revoke execute on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

-- The first account ever created becomes the owner.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.members) then
    insert into public.members (user_id, role) values (new.id, 'owner');
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- If the owner's account was created before this migration ran, make the
-- earliest existing account the owner.
insert into public.members (user_id, role)
select u.id, 'owner'
from auth.users u
where not exists (select 1 from public.members)
order by u.created_at
limit 1;

-- Collections --------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'facilities',
    'rates',
    'materials',
    'labour',
    'transport_presets',
    'cost_factors',
    'message_templates',
    'estimates',
    'clients',
    'settings'
  ]
  loop
    execute format(
      'create table if not exists public.%I (
         id uuid primary key default gen_random_uuid(),
         data jsonb not null default ''{}''::jsonb,
         created_at timestamptz not null default now(),
         updated_at timestamptz not null default now()
       )', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "owner full access" on public.%I', t);
    execute format(
      'create policy "owner full access" on public.%I
         for all to authenticated
         using ((select public.is_owner()))
         with check ((select public.is_owner()))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
  end loop;
end;
$$;

-- Number series for quotes, dockets and challans -----------------------------

create table if not exists public.counters (
  series text primary key,
  value bigint not null default 0
);

alter table public.counters enable row level security;
-- No policies: counters are only touched through next_number().

create or replace function public.next_number(p_series text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v bigint;
begin
  if not public.is_owner() then
    raise exception 'not allowed';
  end if;
  insert into public.counters as c (series, value)
  values (p_series, 1)
  on conflict (series) do update set value = c.value + 1
  returning c.value into v;
  return v;
end;
$$;

revoke execute on function public.next_number(text) from public, anon;
grant execute on function public.next_number(text) to authenticated;
