-- The days and hours the shop opens. Admins change them from the panel.
create table public.opening_days (
  weekday smallint primary key check (weekday between 0 and 6), -- 0 is Sunday
  open boolean not null,
  first_opens time,
  first_closes time,
  second_opens time,
  second_closes time,
  check (not open or first_opens is not null),
  check ((first_opens is null) = (first_closes is null)),
  check ((second_opens is null) = (second_closes is null)),
  check (second_opens is null or first_opens is not null),
  check (first_opens < first_closes),
  check (first_closes < second_opens),
  check (second_opens < second_closes)
);

insert into public.opening_days
  (weekday, open, first_opens, first_closes, second_opens, second_closes)
values
  (0, false, null, null, null, null),
  (1, false, null, null, null, null),
  (2, true, '10:30', '13:30', '17:00', '22:00'),
  (3, true, '10:30', '13:30', '17:00', '22:00'),
  (4, true, '10:30', '13:30', '17:00', '22:00'),
  (5, true, '10:30', '13:30', '17:00', '22:00'),
  (6, true, '16:00', '22:00', null, null);

-- Single dates when the shop does not open, such as holidays.
create table public.closed_dates (
  closed_on date primary key,
  reason text not null default '' check (length(reason) <= 80)
);

alter table public.opening_days enable row level security;
alter table public.closed_dates enable row level security;
revoke all on public.opening_days, public.closed_dates from anon, authenticated;
grant select on public.opening_days, public.closed_dates to anon, authenticated;
grant update on public.opening_days to authenticated;
grant insert, delete on public.closed_dates to authenticated;
grant all on public.opening_days, public.closed_dates to service_role;

create policy "Everyone reads opening days" on public.opening_days for select using (true);
create policy "Admins edit opening days" on public.opening_days for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Everyone reads closed dates" on public.closed_dates for select using (true);
create policy "Admins add closed dates" on public.closed_dates for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins remove closed dates" on public.closed_dates for delete to authenticated
  using ((select private.is_admin()));

-- Whether a booking for this date is still possible. Today ends at closing time.
create function private.is_open_on(p_date date) returns boolean
language sql stable set search_path = ''
as $$
  select exists (
    select 1 from public.opening_days
    where weekday = extract(dow from p_date) and open
      and p_date + coalesce(second_closes, first_closes) > private.shop_now()
  ) and not exists (select 1 from public.closed_dates where closed_on = p_date);
$$;
revoke execute on function private.is_open_on(date) from public, anon, authenticated;

create or replace function public.create_booking(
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
  if not private.is_open_on(p_date) then
    raise exception 'day_closed';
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
