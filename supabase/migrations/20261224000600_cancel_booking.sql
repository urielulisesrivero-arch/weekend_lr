-- Customers can cancel their own bookings. Admins already could, with the same consequences.

-- Changes a booking with its points and its code. Callers check who is asking.
create function private.change_booking_status(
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
revoke execute on function private.change_booking_status(uuid, public.booking_status)
  from public, anon, authenticated;

create or replace function public.set_booking_status(
  p_booking_id uuid, p_status public.booking_status
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform private.change_booking_status(p_booking_id, p_status);
end;
$$;

create function public.cancel_booking(p_booking_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_date date;
begin
  if not private.is_active_user() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select booking_date into v_date from public.bookings
  where id = p_booking_id and customer_id = auth.uid();
  if not found then
    raise exception 'booking_not_found';
  end if;
  -- Bookings have no time, so on that day the customer may have already come. An admin decides.
  if v_date <= private.shop_now()::date then
    raise exception 'too_late_to_cancel';
  end if;
  perform private.change_booking_status(p_booking_id, 'cancelled');
end;
$$;
revoke execute on function public.cancel_booking(uuid) from public, anon;
grant execute on function public.cancel_booking(uuid) to authenticated;
