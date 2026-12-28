-- The page only offers the next 30 days, but a request without the page could book any date.
-- The bookings that already exist do not change. Only this check is new in the function.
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
  if v_use_balance then
    -- The lock stops two bookings from using the same money.
    perform 1 from public.profiles where id = auth.uid() for no key update;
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
