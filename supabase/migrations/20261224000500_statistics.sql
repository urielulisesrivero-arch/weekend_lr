-- Totals for admins. The database adds them up, because the API cuts long lists of rows.
-- A sale counts on the day of the booking. A missed booking is still a sale, because the shop
-- keeps that payment.
create function public.get_statistics(p_from date, p_to date) returns jsonb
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
      where status in ('confirmed', 'no_show') and booking_date between p_from and p_to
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
revoke execute on function public.get_statistics(date, date) from public, anon;
grant execute on function public.get_statistics(date, date) to authenticated;
