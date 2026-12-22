-- Accounts and roles. Clients read through RLS and write only through functions.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.user_role as enum ('customer', 'admin');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (full_name ~ '\S+\s+\S+' and length(full_name) <= 120),
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  email text not null,
  birth_date date not null check (birth_date >= date '1900-01-01'),
  role public.user_role not null default 'customer',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create function private.is_active_user() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active);
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and active and role = 'admin'
  );
$$;

-- The role is never read from the metadata, because the person signing up controls it.
create function private.create_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone, email, birth_date)
  values (
    new.id,
    trim(new.raw_user_meta_data ->> 'full_name'),
    new.raw_user_meta_data ->> 'phone',
    new.email,
    (new.raw_user_meta_data ->> 'birth_date')::date
  );
  return new;
end;
$$;

create trigger create_profile after insert on auth.users
for each row execute function private.create_profile();

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant all on public.profiles to service_role;

create policy "Read own profile, or all as admin" on public.profiles
for select to authenticated
using (id = (select auth.uid()) or (select private.is_admin()));

create function public.update_own_contact(p_full_name text, p_phone text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles set full_name = trim(p_full_name), phone = p_phone
  where id = auth.uid() and active;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
end;
$$;

create function public.set_user_active(p_user_id uuid, p_active boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'cannot_change_own_status';
  end if;
  update public.profiles set active = p_active where id = p_user_id;
  if not found then
    raise exception 'user_not_found';
  end if;
end;
$$;

revoke execute on all functions in schema private from public, anon;
grant execute on function private.is_active_user(), private.is_admin() to authenticated;
revoke execute on function
  public.update_own_contact(text, text), public.set_user_active(uuid, boolean)
from public, anon;
grant execute on function
  public.update_own_contact(text, text), public.set_user_active(uuid, boolean)
to authenticated;
