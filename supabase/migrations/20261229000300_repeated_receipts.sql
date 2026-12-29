-- The other bookings with the same file as receipt, so admins notice it before confirming. Storage
-- keeps a fingerprint of the content of each file, the eTag.
create function public.list_repeated_receipts(p_booking_ids uuid[])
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
    join storage.objects file on file.bucket_id = 'receipts' and file.name = b.receipt_path
    join storage.objects same on same.bucket_id = 'receipts' and same.name <> file.name
      and same.metadata ->> 'eTag' = file.metadata ->> 'eTag'
    join public.bookings other on other.receipt_path = same.name
    join public.profiles p on p.id = other.customer_id
    where b.id = any (p_booking_ids)
    order by other.booking_date desc, other.id;
end;
$$;
revoke execute on function public.list_repeated_receipts(uuid[]) from public, anon;
grant execute on function public.list_repeated_receipts(uuid[]) to authenticated;
