-- The owner decided that the receipt of a cancelled or rejected booking is deleted after 7 days.

-- The fingerprint stays in the booking, so a receipt is still recognized after its file is deleted.
alter table public.bookings add column receipt_etag text;
update public.bookings b set receipt_etag = o.metadata ->> 'eTag'
from storage.objects o where o.bucket_id = 'receipts' and o.name = b.receipt_path;
create index bookings_receipt_etag on public.bookings (receipt_etag);

create function private.copy_receipt_etag() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Without a receipt it is empty, so deleting the data of a customer also deletes it.
  new.receipt_etag := (
    select metadata ->> 'eTag' from storage.objects
    where bucket_id = 'receipts' and name = new.receipt_path
  );
  return new;
end;
$$;
revoke execute on function private.copy_receipt_etag() from public, anon, authenticated;
create trigger copy_receipt_etag before insert or update of receipt_path on public.bookings
  for each row execute function private.copy_receipt_etag();

create or replace function public.list_repeated_receipts(p_booking_ids uuid[])
returns table (
  booking_id uuid, other_id uuid, booking_date date, status public.booking_status, full_name text
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
    select b.id, other.id, other.booking_date, other.status, p.full_name
    from public.bookings b
    join public.bookings other on other.receipt_etag = b.receipt_etag and other.id <> b.id
    join public.profiles p on p.id = other.customer_id
    where b.id = any (p_booking_ids)
    order by other.booking_date desc, other.id;
end;
$$;

-- The same as before, but a cancelled or rejected booking only keeps its receipt for 7 days.
create or replace function public.list_unused_receipts() returns table (path text)
language sql stable set search_path = ''
as $$
  select o.name from storage.objects o
  where o.bucket_id = 'receipts' and o.created_at < now() - interval '25 hours'
    and not exists (
      select 1 from public.bookings b
      where b.receipt_path = o.name and (
        b.status not in ('cancelled', 'rejected')
        or b.reviewed_at is null
        -- RECEIPT_DAYS in receipt.ts has the same number.
        or b.reviewed_at >= now() - interval '7 days'
      )
    )
  order by o.created_at limit 500;
$$;
