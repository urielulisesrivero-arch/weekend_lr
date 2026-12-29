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

-- The same as before, but it always locks the customer, and before the code.
create or replace function public.create_booking(
  p_service_id uuid, p_date date, p_receipt_path text, p_price_cents integer,
  p_redemption_code text default null, p_birthday boolean default false,
  -- Pays with the balance. It is the amount the customer saw, or null to pay with a transfer.
  p_balance_cents bigint default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_service public.services;
  v_redemption public.redemptions;
  v_birthday_year integer;
  v_use_balance boolean := p_balance_cents is not null;
  v_balance bigint;
  v_price integer;
  v_constraint text;
  v_id uuid;
begin
  if not private.is_active_user() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_date is null or p_date < private.shop_now()::date then
    raise exception 'booking_in_the_past';
  end if;
  -- The page offers these days, counting today. DAYS_AHEAD in open-dates.ts has the same number.
  if p_date >= private.shop_now()::date + 30 then
    raise exception 'booking_too_far';
  end if;
  if not private.is_open_on(p_date) then
    raise exception 'day_closed';
  end if;
  -- The lock stops two bookings from using the same money. It goes before the one of the code, as in
  -- change_booking_status, because in another order the two could wait for each other.
  perform 1 from public.profiles where id = auth.uid() for no key update;
  if v_use_balance then
    v_balance := public.get_my_balance();
    if v_balance <= 0 then
      raise exception 'balance_not_available';
    end if;
    -- Another booking or a note may have changed what the customer still has to pay.
    if v_balance <> p_balance_cents then
      raise exception 'balance_changed';
    end if;
  elsif not exists (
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
  v_price := v_service.price_cents;
  if p_birthday and p_redemption_code is not null then
    raise exception 'one_discount_only';
  end if;
  if p_birthday then
    select private.birthday_year(birth_date, p_date) into v_birthday_year
    from public.profiles where id = auth.uid();
    if v_birthday_year is null then
      raise exception 'birthday_not_available';
    end if;
    v_price := private.discounted_price(v_price, 50);
  end if;
  if p_redemption_code is not null then
    -- The lock stops two bookings from using the same code.
    select * into v_redemption from public.redemptions
    where code = p_redemption_code and customer_id = auth.uid() and status = 'active'
    for update;
    if not found then
      raise exception 'code_not_available';
    end if;
    v_price := private.discounted_price(v_price, v_redemption.discount_percent);
  end if;
  if p_price_cents is distinct from v_price then
    raise exception 'price_changed';
  end if;

  begin
    insert into public.bookings
      (customer_id, service_id, booking_date, price_cents, points, receipt_path, birthday_year,
        paid_with_balance)
    values (
      auth.uid(), p_service_id, p_date, v_price,
      case
        when v_birthday_year is not null then 0
        -- Thursdays give double points.
        when extract(isodow from p_date) = 4 then v_service.points * 2
        else v_service.points
      end,
      case when not v_use_balance then p_receipt_path end, v_birthday_year, v_use_balance
    ) returning id into v_id;
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'bookings_birthday_once' then
      raise exception 'birthday_not_available';
    end if;
    raise;
  end;
  if v_use_balance then
    -- The price can be higher than the balance. The customer pays the rest at the shop.
    insert into public.balance_movements (customer_id, kind, amount_cents, booking_id)
    values (auth.uid(), 'booking_paid', -v_price, v_id);
  end if;
  update public.redemptions set status = 'used', booking_id = v_id where id = v_redemption.id;
  return v_id;
end;
$$;
