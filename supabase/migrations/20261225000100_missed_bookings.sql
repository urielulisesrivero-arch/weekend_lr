-- A customer who does not come keeps the payment in favor, and owes nothing for that booking.
-- Taking back points also annuls the unused codes that they paid for.

create or replace function private.change_booking_status(
  p_booking_id uuid, p_status public.booking_status
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_redemption_id uuid;
begin
  -- The lock makes two people acting at once run one after the other.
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
  -- The lock stops the customer from redeeming points while they are taken back.
  perform 1 from public.profiles where id = v_booking.customer_id for no key update;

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
  -- Money that the shop already has goes back to the balance, also when the customer did not come.
  if v_booking.paid_with_balance or v_booking.status = 'confirmed' then
    insert into public.balance_movements (customer_id, kind, amount_cents, booking_id)
    values (v_booking.customer_id, 'booking_returned', v_booking.price_cents, p_booking_id);
  end if;
  -- The appointment did not happen, so a code marked as used is returned too.
  perform private.refund_redemption(id) from public.redemptions
  where booking_id = p_booking_id and status <> 'refunded';

  -- Codes redeemed with points that were taken back are annulled, the latest first. A code already
  -- used stays, and the customer owes its points.
  while v_booking.status = 'confirmed' and 0 > (
    select coalesce(sum(points), 0) from public.point_movements
    where customer_id = v_booking.customer_id
  ) loop
    select id into v_redemption_id from public.redemptions
    where customer_id = v_booking.customer_id and status = 'active'
    order by created_at desc, id limit 1
    for update;
    exit when not found;
    perform private.refund_redemption(v_redemption_id);
  end loop;
end;
$$;

-- The bookings missed before this change follow the same rule.
insert into public.balance_movements (customer_id, kind, amount_cents, booking_id, created_by)
select customer_id, 'booking_returned', price_cents, id, reviewed_by
from public.bookings where status = 'no_show';

-- A missed booking is not a sale, because its payment counts when the customer uses it.
create or replace function public.get_statistics(p_from date, p_to date) returns jsonb
language plpgsql stable set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'invalid_period';
  end if;
  return (
    with days as (
      select booking_date, count(*) as bookings, sum(price_cents) as total_cents
      from public.bookings
      where status = 'confirmed' and booking_date between p_from and p_to
      group by booking_date
    ),
    best_days as (
      select * from days order by total_cents desc, bookings desc, booking_date desc limit 10
    ),
    weekdays as (
      -- From Monday (1) to Sunday (7), with the days without sales too.
      select weekday, coalesce(sum(bookings), 0) as bookings,
        coalesce(sum(total_cents), 0) as total_cents
      from generate_series(1, 7) weekday
      left join days on extract(isodow from booking_date) = weekday
      group by weekday
    )
    select jsonb_build_object(
      'bookings', (select coalesce(sum(bookings), 0) from days),
      'total_cents', (select coalesce(sum(total_cents), 0) from days),
      'points_redeemed', (
        -- Refunded points went back to the customer.
        select coalesce(sum(points), 0) from public.redemptions
        where status <> 'refunded'
          and (created_at at time zone 'America/Argentina/Buenos_Aires')::date
            between p_from and p_to
      ),
      'best_days', (
        select coalesce(
          jsonb_agg(to_jsonb(best_days)
            order by total_cents desc, bookings desc, booking_date desc),
          '[]'
        ) from best_days
      ),
      'weekdays', (select jsonb_agg(to_jsonb(weekdays) order by weekday) from weekdays)
    )
  );
end;
$$;
