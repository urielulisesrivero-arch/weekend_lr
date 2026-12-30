-- A customer can book without a transfer and pay at the shop. The booking stays pending until an admin
-- records the payment, which confirms it, so points, missions, and sales only count from then on.
alter table public.bookings
  add column pay_at_shop boolean not null default false,
  drop constraint bookings_receipt_or_balance,
  add constraint bookings_receipt_or_balance check (
    not (paid_with_balance and pay_at_shop)
    and case when customer_id is null then receipt_path is null
      else (paid_with_balance or pay_at_shop) = (receipt_path is null) end
  );

-- The same as before, and nobody has two unpaid bookings to come, because not showing up is free.
create or replace function private.check_pending_bookings() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.profiles where id = new.customer_id for no key update;
  if new.pay_at_shop and exists (
    select 1 from public.bookings
    where customer_id = new.customer_id and status = 'pending' and pay_at_shop
      and booking_date >= private.shop_now()::date
  ) then
    raise exception 'unpaid_booking_pending';
  end if;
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

-- The same as before, and it can be paid at the shop. The new value has a default, so the version of
-- the site before this change can still book.
drop function public.create_booking(uuid, date, text, integer, text, boolean, bigint);
create function public.create_booking(
  p_service_id uuid, p_date date, p_receipt_path text, p_price_cents integer,
  p_redemption_code text default null, p_birthday boolean default false,
  -- Pays with the balance. It is the amount the customer saw, or null to pay with a transfer.
  p_balance_cents bigint default null,
  p_pay_at_shop boolean default false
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
  elsif not p_pay_at_shop and not exists (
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
        paid_with_balance, pay_at_shop)
    values (
      auth.uid(), p_service_id, p_date, v_price,
      case
        when v_birthday_year is not null then 0
        -- Thursdays give double points.
        when extract(isodow from p_date) = 4 then v_service.points * 2
        else v_service.points
      end,
      case when not v_use_balance and not p_pay_at_shop then p_receipt_path end, v_birthday_year,
      v_use_balance, p_pay_at_shop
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
revoke execute on function
  public.create_booking(uuid, date, text, integer, text, boolean, bigint, boolean)
  from public, anon;
grant execute on function
  public.create_booking(uuid, date, text, integer, text, boolean, bigint, boolean)
  to authenticated;

-- The same as before, and a customer who was going to pay at the shop can miss the booking without
-- having paid. They keep no money in favor, and owe nothing.
create or replace function private.change_booking_status(
  p_booking_id uuid, p_status public.booking_status
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_redemption_id uuid;
begin
  -- The lock makes two people acting at once run one after the other.
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'booking_not_found';
  end if;
  if (v_booking.status, p_status) not in (
    ('pending', 'confirmed'), ('pending', 'rejected'), ('pending', 'cancelled'),
    ('confirmed', 'cancelled'), ('confirmed', 'no_show')
  ) and not (v_booking.pay_at_shop and v_booking.status = 'pending' and p_status = 'no_show') then
    raise exception 'invalid_status_change';
  end if;
  -- The lock stops an admin from changing a mission before this booking counts. It goes before the
  -- lock of the profile, the same order as in `award_changed_mission`.
  perform 1 from public.missions order by id for share;
  -- The lock stops the customer from redeeming points while they are taken back.
  perform 1 from public.profiles where id = v_booking.customer_id for no key update;

  update public.bookings
  set status = p_status, reviewed_at = now(), reviewed_by = auth.uid()
  where id = p_booking_id;

  if p_status = 'confirmed' then
    insert into public.point_movements (customer_id, kind, points, booking_id)
    values (v_booking.customer_id, 'booking_earned', v_booking.points, p_booking_id);
    perform private.earn_missions(v_booking.customer_id, v_booking.booking_date);
    return;
  end if;

  if v_booking.status = 'confirmed' then
    insert into public.point_movements (customer_id, kind, points, booking_id)
    values (v_booking.customer_id, 'booking_reversed', -v_booking.points, p_booking_id);
    perform private.reverse_missions(v_booking.customer_id, v_booking.booking_date);
  end if;
  -- Money that the shop already has goes back to the balance, also when the customer did not come.
  if v_booking.paid_with_balance or v_booking.status = 'confirmed' then
    insert into public.balance_movements (customer_id, kind, amount_cents, booking_id)
    values (v_booking.customer_id, 'booking_returned', v_booking.price_cents, p_booking_id);
  end if;
  -- The appointment did not happen, so a code marked as used is returned too.
  perform private.refund_redemption(id) from public.redemptions
  where booking_id = p_booking_id and status <> 'refunded';

  -- Codes redeemed with points that were taken back are annulled, the latest first. A code already
  -- used stays, and the customer owes its points.
  while v_booking.status = 'confirmed' and 0 > (
    select coalesce(sum(points), 0) from public.point_movements
    where customer_id = v_booking.customer_id
  ) loop
    select id into v_redemption_id from public.redemptions
    where customer_id = v_booking.customer_id and status = 'active'
    order by created_at desc, id limit 1
    for update;
    exit when not found;
    perform private.refund_redemption(v_redemption_id);
  end loop;
end;
$$;

-- The same as before, and it also reminds the ones that are paid at the shop, with the amount.
drop function public.claim_booking_reminders(date);
create function public.claim_booking_reminders(p_date date)
returns table (
  booking_id uuid, email text, full_name text, service_name text, has_birthday_discount boolean,
  -- Null when it is already paid.
  pay_at_shop_cents integer
)
language sql security definer set search_path = ''
as $$
  with claimed as (
    update public.bookings set reminded_at = now()
    where id in (
      select b.id from public.bookings b
      where b.booking_date = p_date and b.reminded_at is null
        and (b.status = 'confirmed' or (b.status = 'pending' and b.pay_at_shop))
        and private.opens_on(p_date)
      order by b.created_at, b.id limit 50
      for update skip locked
    )
    returning id, customer_id, service_id, birthday_year, status, price_cents
  )
  select c.id, p.email, p.full_name, s.name, c.birthday_year is not null,
    case when c.status = 'pending' then c.price_cents end
  from claimed c
  join public.profiles p on p.id = c.customer_id
  join public.services s on s.id = c.service_id;
$$;
revoke execute on function public.claim_booking_reminders(date) from public, anon, authenticated;
grant execute on function public.claim_booking_reminders(date) to service_role;
