-- An admin can delete the personal data of a customer who asks for it. The bookings and the codes
-- stay without a customer, so the statistics do not change.
alter table public.bookings
  alter column customer_id drop not null,
  drop constraint bookings_receipt_or_balance,
  add constraint bookings_receipt_or_balance check (
    case when customer_id is null then receipt_path is null
      else paid_with_balance = (receipt_path is null) end
  );
alter table public.redemptions alter column customer_id drop not null;

create function public.erase_customer(p_user_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_role public.user_role;
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- The locks stop another change of a booking, or a new one, in the meantime. The bookings go
  -- first, the same order as in `change_booking_status`.
  perform 1 from public.bookings where customer_id = p_user_id order by id for update;
  select role into v_role from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'user_not_found';
  end if;
  if v_role = 'admin' then
    raise exception 'user_is_admin';
  end if;
  -- The shop would expect someone without knowing who.
  if exists (
    select 1 from public.bookings
    where customer_id = p_user_id and (
      status = 'pending'
      or (status = 'confirmed' and booking_date >= private.shop_now()::date)
    )
  ) then
    raise exception 'has_active_bookings';
  end if;

  -- The daily task deletes the files of the receipts, because no booking uses them now. The reason
  -- of a rejection is free text, so it can say something about the customer.
  update public.bookings
  set customer_id = null, receipt_path = null, rejection_reason = null
  where customer_id = p_user_id;
  update public.redemptions set customer_id = null where customer_id = p_user_id;
  -- Supabase writes the name and the email of whoever signs in.
  delete from auth.audit_log_entries
  where payload ->> 'actor_id' = p_user_id::text
    or payload -> 'traits' ->> 'user_id' = p_user_id::text;
  -- The profile and everything else of the customer are deleted with the account.
  delete from auth.users where id = p_user_id;
end;
$$;
revoke execute on function public.erase_customer(uuid) from public, anon;
grant execute on function public.erase_customer(uuid) to authenticated;
