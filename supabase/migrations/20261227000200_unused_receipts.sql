-- Receipts that no booking uses are deleted after a day, because they hold bank details.

-- Without this, a booking could take a receipt while it is being deleted. A receipt can only be
-- booked during its first day, and it is deleted later than that.
create function private.check_receipt_age() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1 from storage.objects
    where bucket_id = 'receipts' and name = new.receipt_path
      and created_at < now() - interval '24 hours'
  ) then
    -- The customer reads that it was not found, and uploads it again.
    raise exception 'receipt_required';
  end if;
  return new;
end;
$$;
revoke execute on function private.check_receipt_age() from public, anon, authenticated;
create trigger check_receipt_age before insert on public.bookings
  for each row execute function private.check_receipt_age();

-- The files have to be deleted through the Storage API, so this only says which ones. The extra
-- hour leaves time for the bookings that are being saved.
create function public.list_unused_receipts() returns table (path text)
language sql stable set search_path = ''
as $$
  select o.name from storage.objects o
  where o.bucket_id = 'receipts' and o.created_at < now() - interval '25 hours'
    and not exists (select 1 from public.bookings b where b.receipt_path = o.name)
  order by o.created_at limit 500;
$$;
revoke execute on function public.list_unused_receipts() from public, anon, authenticated;
grant execute on function public.list_unused_receipts() to service_role;
