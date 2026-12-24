-- Customers book a day, not a time or a barber, so those columns are no longer needed.
drop function public.create_booking(uuid, uuid, timestamptz, text);

-- The current date in the shop, whatever time zone the server uses.
create function private.shop_now() returns timestamp
language sql stable set search_path = ''
as $$
  select now() at time zone 'America/Argentina/Buenos_Aires';
$$;
revoke execute on function private.shop_now() from public, anon, authenticated;

alter table public.bookings add column booking_date date;
update public.bookings
set booking_date = (starts_at at time zone 'America/Argentina/Buenos_Aires')::date;
alter table public.bookings
  alter column booking_date set not null,
  drop constraint bookings_no_overlap,
  drop column barber_id,
  drop column starts_at,
  drop column ends_at;
create index on public.bookings (booking_date);

drop table public.barbers;
alter table public.services drop column duration_minutes;

create function public.create_booking(
  p_service_id uuid, p_date date, p_receipt_path text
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
  if p_date is null or p_date < private.shop_now()::date then
    raise exception 'booking_in_the_past';
  end if;
  if not exists (
    select 1 from storage.objects
    where bucket_id = 'receipts' and name = p_receipt_path
      and name like auth.uid()::text || '/%'
  ) then
    raise exception 'receipt_required';
  end if;
  select * into v_service from public.services where id = p_service_id and active;
  if not found then
    raise exception 'service_not_available';
  end if;

  insert into public.bookings
    (customer_id, service_id, booking_date, price_cents, points, receipt_path)
  values (
    auth.uid(), p_service_id, p_date, v_service.price_cents, v_service.points, p_receipt_path
  ) returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.create_booking(uuid, date, text) from public, anon;
grant execute on function public.create_booking(uuid, date, text) to authenticated;

-- Starting services. Admins change them from the panel.
insert into public.services (name, price_cents, points) values
  ('Corte', 1500000, 100),
  ('Corte y barba', 1700000, 100),
  ('Barba', 1000000, 100);
