-- Bookings paid by transfer, the points history, and redemption codes.
create extension if not exists btree_gist with schema extensions;

create type public.booking_status as enum
  ('pending', 'confirmed', 'rejected', 'cancelled', 'no_show');
create type public.redemption_status as enum ('active', 'used', 'refunded');
create type public.point_movement_kind as enum
  ('booking_earned', 'booking_reversed', 'redeemed', 'redemption_refunded');

create table public.barbers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (trim(name) <> ''),
  active boolean not null default true
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null check (trim(name) <> ''),
  price_cents integer not null check (price_cents > 0),
  duration_minutes integer not null check (duration_minutes between 5 and 480),
  points integer not null check (points >= 0),
  active boolean not null default true
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  barber_id uuid not null references public.barbers (id),
  service_id uuid not null references public.services (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  status public.booking_status not null default 'pending',
  -- Copied from the service, so later price changes do not alter past bookings.
  price_cents integer not null,
  points integer not null,
  receipt_path text not null unique,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  constraint bookings_no_overlap exclude using gist (
    barber_id with =, tstzrange(starts_at, ends_at) with &&
  ) where (status in ('pending', 'confirmed'))
);
create index on public.bookings (customer_id);

create table public.redemptions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  booking_id uuid references public.bookings (id) on delete cascade,
  code text not null constraint redemptions_code_key unique check (code ~ '^[A-Z0-9]{5}$'),
  points integer not null check (points > 0),
  status public.redemption_status not null default 'active',
  created_at timestamptz not null default now()
);
create index on public.redemptions (customer_id);
create index on public.redemptions (booking_id);

create table public.point_movements (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  kind public.point_movement_kind not null,
  points integer not null,
  booking_id uuid references public.bookings (id) on delete cascade,
  redemption_id uuid references public.redemptions (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(booking_id, redemption_id) = 1),
  -- Each movement can happen only once per booking or redemption.
  unique (booking_id, kind),
  unique (redemption_id, kind)
);
create index on public.point_movements (customer_id);

create view public.points_balances with (security_invoker = true) as
  select customer_id, sum(points)::integer as points
  from public.point_movements group by customer_id;

alter table public.barbers enable row level security;
alter table public.services enable row level security;
alter table public.bookings enable row level security;
alter table public.redemptions enable row level security;
alter table public.point_movements enable row level security;

revoke all on public.barbers, public.services, public.bookings, public.redemptions,
  public.point_movements, public.points_balances from anon, authenticated;
grant select on public.barbers, public.services to anon, authenticated;
grant insert, update on public.barbers, public.services to authenticated;
grant select on public.bookings, public.redemptions, public.point_movements,
  public.points_balances to authenticated;
grant all on public.barbers, public.services, public.bookings, public.redemptions,
  public.point_movements, public.points_balances to service_role;

create policy "Everyone reads barbers" on public.barbers for select using (true);
create policy "Admins add barbers" on public.barbers for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins edit barbers" on public.barbers for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Everyone reads services" on public.services for select using (true);
create policy "Admins add services" on public.services for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins edit services" on public.services for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Read own bookings, or all as admin" on public.bookings for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.is_admin()));
create policy "Read own redemptions, or all as admin" on public.redemptions
  for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.is_admin()));
create policy "Read own points, or all as admin" on public.point_movements
  for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.is_admin()));

-- Receipts hold bank details: only their owner and the admins can open them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

create policy "Upload own receipts" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_active_user())
  );
create policy "Read own receipts, or all as admin" on storage.objects for select to authenticated
  using (
    bucket_id = 'receipts'
    and ((storage.foldername(name))[1] = (select auth.uid())::text
      or (select private.is_admin()))
  );

create function public.create_booking(
  p_barber_id uuid, p_service_id uuid, p_starts_at timestamptz, p_receipt_path text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_service public.services;
  v_id uuid;
begin
  if not private.is_active_user() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_starts_at is null or p_starts_at <= now() then
    raise exception 'booking_in_the_past';
  end if;
  if not exists (
    select 1 from storage.objects
    where bucket_id = 'receipts' and name = p_receipt_path
      and name like auth.uid()::text || '/%'
  ) then
    raise exception 'receipt_required';
  end if;
  if not exists (select 1 from public.barbers where id = p_barber_id and active) then
    raise exception 'barber_not_available';
  end if;
  select * into v_service from public.services where id = p_service_id and active;
  if not found then
    raise exception 'service_not_available';
  end if;

  insert into public.bookings
    (customer_id, barber_id, service_id, starts_at, ends_at, price_cents, points, receipt_path)
  values (
    auth.uid(), p_barber_id, p_service_id, p_starts_at,
    p_starts_at + make_interval(mins => v_service.duration_minutes),
    v_service.price_cents, v_service.points, p_receipt_path
  ) returning id into v_id;
  return v_id;
exception
  when exclusion_violation then raise exception 'slot_taken';
end;
$$;

-- Callers decide whether a used code can be refunded. Nothing is refunded twice.
create function private.refund_redemption(p_redemption_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_redemption public.redemptions;
begin
  update public.redemptions set status = 'refunded'
  where id = p_redemption_id and status <> 'refunded'
  returning * into v_redemption;
  if not found then
    raise exception 'redemption_not_active';
  end if;
  insert into public.point_movements (customer_id, kind, points, redemption_id)
  values (v_redemption.customer_id, 'redemption_refunded', v_redemption.points, v_redemption.id);
end;
$$;

create function public.set_booking_status(
  p_booking_id uuid, p_status public.booking_status
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_booking public.bookings;
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- The lock makes two admins acting at once run one after the other.
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'booking_not_found';
  end if;
  if (v_booking.status, p_status) not in (
    ('pending', 'confirmed'), ('pending', 'rejected'), ('pending', 'cancelled'),
    ('confirmed', 'cancelled'), ('confirmed', 'no_show')
  ) then
    raise exception 'invalid_status_change';
  end if;

  update public.bookings
  set status = p_status, reviewed_at = now(), reviewed_by = auth.uid()
  where id = p_booking_id;

  if p_status = 'confirmed' then
    insert into public.point_movements (customer_id, kind, points, booking_id)
    values (v_booking.customer_id, 'booking_earned', v_booking.points, p_booking_id);
    return;
  end if;

  if v_booking.status = 'confirmed' then
    insert into public.point_movements (customer_id, kind, points, booking_id)
    values (v_booking.customer_id, 'booking_reversed', -v_booking.points, p_booking_id);
  end if;
  -- The appointment did not happen, so a code marked as used is returned too.
  perform private.refund_redemption(id) from public.redemptions
  where booking_id = p_booking_id and status <> 'refunded';
end;
$$;

create function public.redeem_points(p_points integer, p_booking_id uuid default null) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  c_alphabet constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  v_constraint text;
  v_code text;
  v_id uuid;
begin
  if p_points is null or p_points <= 0 then
    raise exception 'invalid_points';
  end if;
  if p_booking_id is not null then
    perform 1 from public.bookings
    where id = p_booking_id and customer_id = auth.uid() and status in ('pending', 'confirmed')
    for update;
    if not found then
      raise exception 'booking_not_found';
    end if;
  end if;
  -- The lock stops two requests from spending the same points.
  perform 1 from public.profiles where id = auth.uid() and active for update;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_points > (
    select coalesce(sum(points), 0) from public.point_movements where customer_id = auth.uid()
  ) then
    raise exception 'not_enough_points';
  end if;

  loop
    -- Random UUIDs come from a secure source, so codes cannot be predicted.
    select string_agg(
      substr(c_alphabet, 1 + ('x' || substr(md5(gen_random_uuid()::text), 1, 7))::bit(28)::int % 36, 1),
      ''
    ) into v_code from generate_series(1, 5);
    begin
      insert into public.redemptions (customer_id, booking_id, code, points)
      values (auth.uid(), p_booking_id, v_code, p_points) returning id into v_id;
      exit;
    exception when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint <> 'redemptions_code_key' then
        raise;
      end if;
    end;
  end loop;

  insert into public.point_movements (customer_id, kind, points, redemption_id)
  values (auth.uid(), 'redeemed', -p_points, v_id);
  return v_code;
end;
$$;

create function public.use_redemption(p_code text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.redemptions set status = 'used'
  where code = upper(trim(p_code)) and status = 'active';
  if not found then
    raise exception 'redemption_not_active';
  end if;
end;
$$;

create function public.refund_redemption(p_code text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select id into v_id from public.redemptions
  where code = upper(trim(p_code)) and status = 'active' for update;
  perform private.refund_redemption(v_id);
end;
$$;

revoke execute on function private.refund_redemption(uuid) from public, anon, authenticated;
revoke execute on function
  public.create_booking(uuid, uuid, timestamptz, text),
  public.set_booking_status(uuid, public.booking_status),
  public.redeem_points(integer, uuid),
  public.use_redemption(text),
  public.refund_redemption(text)
from public, anon;
grant execute on function
  public.create_booking(uuid, uuid, timestamptz, text),
  public.set_booking_status(uuid, public.booking_status),
  public.redeem_points(integer, uuid),
  public.use_redemption(text),
  public.refund_redemption(text)
to authenticated;
