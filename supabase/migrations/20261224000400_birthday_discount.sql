-- Half price on the birthday and the two following days, once for each birthday.
alter table public.bookings
  add column birthday_year integer; -- The year of the birthday, or null without this discount.

-- A rejected or cancelled booking gives the discount back. Missing the booking does not.
create unique index bookings_birthday_once on public.bookings (customer_id, birthday_year)
  where status not in ('rejected', 'cancelled');

-- The year of the birthday whose discount covers this date, or null when none does.
-- The days after a birthday in late December belong to the year before. People born on February 29
-- have their birthday on February 28 in the other years. `birthdayYear` in the app does the same.
create function private.birthday_year(p_birth_date date, p_date date) returns integer
language sql immutable set search_path = ''
as $$
  select y from generate_series(
    extract(year from p_date)::integer - 1, extract(year from p_date)::integer
  ) y
  where p_date - (
    p_birth_date + make_interval(years => y - extract(year from p_birth_date)::integer)
  )::date between 0 and 2;
$$;
revoke execute on function private.birthday_year(date, date) from public, anon, authenticated;

-- Customers cannot change their birth date, because the discount depends on it.
create function public.set_birth_date(p_user_id uuid, p_birth_date date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_birth_date is null or p_birth_date > private.shop_now()::date then
    raise exception 'invalid_birth_date';
  end if;
  update public.profiles set birth_date = p_birth_date where id = p_user_id;
  if not found then
    raise exception 'user_not_found';
  end if;
end;
$$;
revoke execute on function public.set_birth_date(uuid, date) from public, anon;
grant execute on function public.set_birth_date(uuid, date) to authenticated;

drop function public.create_booking(uuid, date, text, integer, text);

create function public.create_booking(
  p_service_id uuid, p_date date, p_receipt_path text, p_price_cents integer,
  p_redemption_code text default null, p_birthday boolean default false
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_service public.services;
  v_redemption public.redemptions;
  v_birthday_year integer;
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
      (customer_id, service_id, booking_date, price_cents, points, receipt_path, birthday_year)
    values (
      auth.uid(), p_service_id, p_date, v_price,
      case
        when v_birthday_year is not null then 0
        -- Thursdays give double points.
        when extract(isodow from p_date) = 4 then v_service.points * 2
        else v_service.points
      end,
      p_receipt_path, v_birthday_year
    ) returning id into v_id;
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'bookings_birthday_once' then
      raise exception 'birthday_not_available';
    end if;
    raise;
  end;
  update public.redemptions set status = 'used', booking_id = v_id where id = v_redemption.id;
  return v_id;
end;
$$;
revoke execute on function public.create_booking(uuid, date, text, integer, text, boolean)
  from public, anon;
grant execute on function public.create_booking(uuid, date, text, integer, text, boolean)
  to authenticated;
