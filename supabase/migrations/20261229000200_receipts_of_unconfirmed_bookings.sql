-- Booking and cancelling left a receipt each time, so one account could still fill the storage. Now
-- the receipts of the bookings whose payment nobody confirmed also have a limit.
create or replace function private.check_unused_receipts() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_folder text := split_part(new.name, '/', 1);
  v_unused bigint;
  v_unconfirmed bigint;
begin
  perform 1 from public.profiles where id::text = v_folder for no key update;
  -- A backup is restored with the files first, when the accounts are not there yet.
  if not found then
    return new;
  end if;
  select count(*) into v_unused from storage.objects o
  where o.bucket_id = 'receipts' and starts_with(o.name, v_folder || '/')
    and not exists (select 1 from public.bookings b where b.receipt_path = o.name);
  -- MAX_UNUSED_RECEIPTS in receipt.ts has the same number.
  if v_unused >= 10 then
    -- Storage only passes on the code, and receipt.ts looks for it.
    raise exception 'too_many_receipts' using errcode = 'WR001';
  end if;
  -- Confirming a booking always adds a movement, and nothing deletes it. The date is the one of the
  -- booking, because restoring a backup changes the one of the files.
  select count(*) into v_unconfirmed from public.bookings b
  where b.customer_id::text = v_folder and b.receipt_path is not null
    and b.created_at > now() - interval '30 days'
    and not exists (
      select 1 from public.point_movements m
      where m.booking_id = b.id and m.kind = 'booking_earned'
    );
  -- MAX_UNCONFIRMED_RECEIPTS in receipt.ts has the same number.
  if v_unused + v_unconfirmed >= 20 then
    raise exception 'too_many_unconfirmed_receipts' using errcode = 'WR002';
  end if;
  return new;
end;
$$;
