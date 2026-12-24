-- Customers send the price they saw, because they transfer that amount before booking.
drop function public.create_booking(uuid, date, text);

create function public.create_booking(
  p_service_id uuid, p_date date, p_receipt_path text, p_price_cents integer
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
  if p_price_cents is distinct from v_service.price_cents then
    raise exception 'price_changed';
  end if;

  insert into public.bookings
    (customer_id, service_id, booking_date, price_cents, points, receipt_path)
  values (
    auth.uid(), p_service_id, p_date, v_service.price_cents, v_service.points, p_receipt_path
  ) returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.create_booking(uuid, date, text, integer) from public, anon;
grant execute on function public.create_booking(uuid, date, text, integer) to authenticated;
