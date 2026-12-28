-- Without these, one account could fill the storage, or the list of bookings that admins review.
-- They are triggers so they also stop the requests that do not come from the page. Both lock the
-- customer first, because many requests at the same time would not see each other.

-- A receipt that no booking uses is deleted a day later, and then it does not count anymore.
create function private.check_unused_receipts() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_folder text := split_part(new.name, '/', 1);
begin
  perform 1 from public.profiles where id::text = v_folder for no key update;
  -- A backup is restored with the files first, when the accounts are not there yet.
  if not found then
    return new;
  end if;
  -- MAX_UNUSED_RECEIPTS in receipt.ts has the same number.
  if (
    select count(*) from storage.objects o
    where o.bucket_id = 'receipts' and starts_with(o.name, v_folder || '/')
      and not exists (select 1 from public.bookings b where b.receipt_path = o.name)
  ) >= 10 then
    -- Storage only passes on the code, and receipt.ts looks for it.
    raise exception 'too_many_receipts' using errcode = 'WR001';
  end if;
  return new;
end;
$$;
revoke execute on function private.check_unused_receipts() from public, anon, authenticated;
create trigger check_unused_receipts before insert on storage.objects
  for each row when (new.bucket_id = 'receipts')
  execute function private.check_unused_receipts();

-- A day that already passed does not count, so nobody is stuck if an admin forgets to review one.
create function private.check_pending_bookings() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.profiles where id = new.customer_id for no key update;
  -- MAX_PENDING in booking.ts has the same number.
  if (
    select count(*) from public.bookings
    where customer_id = new.customer_id and status = 'pending'
      and booking_date >= private.shop_now()::date
  ) >= 5 then
    raise exception 'too_many_pending';
  end if;
  return new;
end;
$$;
revoke execute on function private.check_pending_bookings() from public, anon, authenticated;
create trigger check_pending_bookings before insert on public.bookings
  for each row when (new.status = 'pending')
  execute function private.check_pending_bookings();
