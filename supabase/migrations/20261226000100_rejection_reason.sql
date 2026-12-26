-- Customers see why their booking was rejected. The policy of the bookings already hides it from
-- other customers. It is empty in the bookings rejected before this change.
alter table public.bookings
  add column rejection_reason text,
  add constraint bookings_rejection_reason_check check (
    rejection_reason is null
    or (status = 'rejected' and trim(rejection_reason) <> '' and length(rejection_reason) <= 300)
  );

-- The reason is optional here, so the version of the site before this change can still reject.
drop function public.set_booking_status(uuid, public.booking_status);
create function public.set_booking_status(
  p_booking_id uuid, p_status public.booking_status, p_rejection_reason text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform private.change_booking_status(p_booking_id, p_status);
  if p_rejection_reason is not null then
    update public.bookings set rejection_reason = p_rejection_reason where id = p_booking_id;
  end if;
end;
$$;
revoke execute on function public.set_booking_status(uuid, public.booking_status, text)
  from public, anon;
grant execute on function public.set_booking_status(uuid, public.booking_status, text)
  to authenticated;
