-- The owner decided that when the day of a booking comes and nobody confirmed it, a customer who had
-- paid gets another day instead of the money back. An admin confirms the payment and chooses the day
-- at once, so the points and the missions only count for the new one. Returns the day that it had.
create function public.reschedule_booking(p_booking_id uuid, p_date date) returns date
language plpgsql security definer set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_today date := private.shop_now()::date;
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- The first lock of `change_booking_status`, which takes the others in its order.
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'booking_not_found';
  end if;
  -- The ones to pay at the shop have no payment to keep.
  if v_booking.status <> 'pending' or v_booking.pay_at_shop then
    raise exception 'invalid_status_change';
  end if;
  -- Until the day before, the customer can change it.
  if v_booking.booking_date > v_today then
    raise exception 'day_to_come';
  end if;
  -- The same days as in `move_booking`.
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

  -- The price stays, also with the birthday discount: the customer paid in time. It is not one of
  -- the changes of the customer, so `moves` stays too. Thursdays give double points.
  update public.bookings
  set booking_date = p_date, reminded_at = null,
    points = v_booking.points
      / case when extract(isodow from v_booking.booking_date) = 4 then 2 else 1 end
      * case when extract(isodow from p_date) = 4 then 2 else 1 end
  where id = p_booking_id;
  perform private.change_booking_status(p_booking_id, 'confirmed');
  return v_booking.booking_date;
end;
$$;
revoke execute on function public.reschedule_booking(uuid, date) from public, anon;
grant execute on function public.reschedule_booking(uuid, date) to authenticated;
