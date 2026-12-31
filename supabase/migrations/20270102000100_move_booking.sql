-- A customer can change the day of a booking until the day before, without paying again. The owner
-- decided up to 3 times.
alter type public.point_movement_kind add value 'booking_moved';

alter table public.bookings
  add column moves smallint not null default 0 check (moves between 0 and 3),
  -- The last time, to limit the emails to the admins.
  add column moved_at timestamptz;

-- Each change of day can add its own movement. The others still happen only once per booking.
alter table public.point_movements drop constraint point_movements_booking_id_kind_key;
create unique index point_movements_booking_once on public.point_movements (booking_id, kind)
  where kind in ('booking_earned', 'booking_reversed');
create index point_movements_booking on public.point_movements (booking_id);

-- Codes redeemed with points that were taken back are annulled, the latest first. A code already
-- used stays, and the customer owes its points. Callers lock the profile of the customer first.
create function private.annul_codes(p_customer_id uuid) returns void
language plpgsql set search_path = ''
as $$
declare
  v_redemption_id uuid;
begin
  while 0 > (
    select coalesce(sum(points), 0) from public.point_movements where customer_id = p_customer_id
  ) loop
    select id into v_redemption_id from public.redemptions
    where customer_id = p_customer_id and status = 'active'
    order by created_at desc, id limit 1
    for update;
    exit when not found;
    perform private.refund_redemption(v_redemption_id);
  end loop;
end;
$$;
revoke execute on function private.annul_codes(uuid) from public, anon, authenticated;

-- The same as before, with the codes in their own function.
create or replace function private.change_booking_status(
  p_booking_id uuid, p_status public.booking_status
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_booking public.bookings;
begin
  -- The lock makes two people acting at once run one after the other.
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'booking_not_found';
  end if;
  if (v_booking.status, p_status) not in (
    ('pending', 'confirmed'), ('pending', 'rejected'), ('pending', 'cancelled'),
    ('confirmed', 'cancelled'), ('confirmed', 'no_show')
  ) and not (v_booking.pay_at_shop and v_booking.status = 'pending' and p_status = 'no_show') then
    raise exception 'invalid_status_change';
  end if;
  -- The lock stops an admin from changing a mission before this booking counts. It goes before the
  -- lock of the profile, the same order as in `award_changed_mission`.
  perform 1 from public.missions order by id for share;
  -- The lock stops the customer from redeeming points while they are taken back.
  perform 1 from public.profiles where id = v_booking.customer_id for no key update;

  update public.bookings
  set status = p_status, reviewed_at = now(), reviewed_by = auth.uid()
  where id = p_booking_id;

  if p_status = 'confirmed' then
    insert into public.point_movements (customer_id, kind, points, booking_id)
    values (v_booking.customer_id, 'booking_earned', v_booking.points, p_booking_id);
    perform private.earn_missions(v_booking.customer_id, v_booking.booking_date);
    return;
  end if;

  if v_booking.status = 'confirmed' then
    insert into public.point_movements (customer_id, kind, points, booking_id)
    values (v_booking.customer_id, 'booking_reversed', -v_booking.points, p_booking_id);
    perform private.reverse_missions(v_booking.customer_id, v_booking.booking_date);
  end if;
  -- Money that the shop already has goes back to the balance, also when the customer did not come.
  if v_booking.paid_with_balance or v_booking.status = 'confirmed' then
    insert into public.balance_movements (customer_id, kind, amount_cents, booking_id)
    values (v_booking.customer_id, 'booking_returned', v_booking.price_cents, p_booking_id);
  end if;
  -- The appointment did not happen, so a code marked as used is returned too.
  perform private.refund_redemption(id) from public.redemptions
  where booking_id = p_booking_id and status <> 'refunded';

  if v_booking.status = 'confirmed' then
    perform private.annul_codes(v_booking.customer_id);
  end if;
end;
$$;

-- Changes the day of a booking of the caller, and returns the one it had. The price, the payment,
-- and the discount are the same.
create function public.move_booking(p_booking_id uuid, p_date date) returns date
language plpgsql security definer set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_today date := private.shop_now()::date;
  v_points integer;
begin
  if not private.is_active_user() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- The locks go in the same order as in `change_booking_status`.
  select * into v_booking from public.bookings
  where id = p_booking_id and customer_id = auth.uid() for update;
  if not found then
    raise exception 'booking_not_found';
  end if;
  if v_booking.status not in ('pending', 'confirmed') then
    raise exception 'invalid_status_change';
  end if;
  -- The same limit as `cancel_booking`.
  if v_booking.booking_date <= v_today then
    raise exception 'too_late_to_move';
  end if;
  -- MAX_MOVES in move.ts has the same number.
  if v_booking.moves >= 3 then
    raise exception 'too_many_moves';
  end if;
  -- The same days as in `private.book`.
  if p_date is null or p_date < v_today then
    raise exception 'booking_in_the_past';
  end if;
  if p_date = v_booking.booking_date then
    raise exception 'same_day';
  end if;
  if p_date >= v_today + 30 then
    raise exception 'booking_too_far';
  end if;
  if not private.is_open_on(p_date) then
    raise exception 'day_closed';
  end if;
  perform 1 from public.missions order by id for share;
  perform 1 from public.profiles where id = v_booking.customer_id for no key update;
  -- The discount is part of the price that was paid, so the new day has to be one of its days.
  if v_booking.birthday_year is not null and v_booking.birthday_year is distinct from (
    select private.birthday_year(birth_date, p_date)
    from public.profiles where id = v_booking.customer_id
  ) then
    raise exception 'birthday_not_available';
  end if;

  -- Thursdays give double points. The rest is what the services gave when they were booked.
  v_points := v_booking.points
    / case when extract(isodow from v_booking.booking_date) = 4 then 2 else 1 end
    * case when extract(isodow from p_date) = 4 then 2 else 1 end;
  update public.bookings
  set booking_date = p_date, points = v_points, moves = moves + 1, moved_at = now(),
    reminded_at = null
  where id = p_booking_id;

  if v_booking.status = 'confirmed' then
    if v_points <> v_booking.points then
      insert into public.point_movements (customer_id, kind, points, booking_id)
      values (v_booking.customer_id, 'booking_moved', v_points - v_booking.points, p_booking_id);
    end if;
    perform private.reverse_missions(v_booking.customer_id, v_booking.booking_date);
    perform private.earn_missions(v_booking.customer_id, p_date);
    perform private.annul_codes(v_booking.customer_id);
  end if;
  return v_booking.booking_date;
end;
$$;
revoke execute on function public.move_booking(uuid, date) from public, anon;
grant execute on function public.move_booking(uuid, date) to authenticated;

-- The same as before. With a booking, it does not count that one, to know where it can be moved.
drop function public.list_birthday_dates();
create function public.list_birthday_dates(p_booking_id uuid default null) returns setof date
language sql stable security definer set search_path = ''
as $$
  select date from (
    select private.shop_now()::date + days as date from generate_series(0, 29) days
  ) dates
  cross join lateral (
    select private.birthday_year(birth_date, date) as year
    from public.profiles where id = auth.uid()
  ) birthday
  where year is not null and not exists (
    select 1 from public.bookings
    where customer_id = auth.uid() and birthday_year = year and id is distinct from p_booking_id
      and status not in ('rejected', 'cancelled')
  )
  order by date;
$$;
revoke execute on function public.list_birthday_dates(uuid) from public, anon;
grant execute on function public.list_birthday_dates(uuid) to authenticated;
