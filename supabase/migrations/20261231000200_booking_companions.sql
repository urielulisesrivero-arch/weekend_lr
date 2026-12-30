-- A booking can be for several people, like a customer and their child. `service_id` in the booking is
-- the one of the customer, and this table has the ones of the others. The price and the points of the
-- booking are the total, so payments, balance, points, and sales work as with one person.
create table public.booking_companions (
  booking_id uuid not null references public.bookings (id) on delete cascade,
  position smallint not null check (position between 1 and 4),
  service_id uuid not null references public.services (id),
  -- Without `service_id`: with it, the API would find two ways from a booking to its services.
  primary key (booking_id, position)
);
alter table public.booking_companions enable row level security;
revoke all on public.booking_companions from anon, authenticated;
grant select on public.booking_companions to authenticated;
grant all on public.booking_companions to service_role;
-- The policy of the bookings already decides which ones each person reads.
create policy "Read the companions of the bookings that you read" on public.booking_companions
  for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));

-- The same as before, with companions. The new value has a default, so the version of the site
-- before this change can still book.
drop function public.create_booking(uuid, date, text, integer, text, boolean, bigint, boolean);
create function public.create_booking(
  p_service_id uuid, p_date date, p_receipt_path text, p_price_cents integer,
  p_redemption_code text default null, p_birthday boolean default false,
  -- Pays with the balance. It is the amount the customer saw, or null to pay with a transfer.
  p_balance_cents bigint default null,
  p_pay_at_shop boolean default false,
  -- The service of each other person who comes with the customer.
  p_companion_service_ids uuid[] default '{}'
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
  v_companions integer;
  v_companions_price integer;
  v_companions_points integer;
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
  -- MAX_PEOPLE in booking.ts counts the customer too.
  if cardinality(p_companion_service_ids) > 4 then
    raise exception 'too_many_people';
  end if;
  select count(*), coalesce(sum(s.price_cents), 0), coalesce(sum(s.points), 0)
  into v_companions, v_companions_price, v_companions_points
  from unnest(p_companion_service_ids) as c (service_id)
  join public.services s on s.id = c.service_id and s.active;
  if v_companions is distinct from cardinality(p_companion_service_ids) then
    raise exception 'service_not_available';
  end if;
  -- After the discount, because it is only for the service of the customer.
  v_price := v_price + v_companions_price;
  if p_price_cents is distinct from v_price then
    raise exception 'price_changed';
  end if;

  begin
    insert into public.bookings
      (customer_id, service_id, booking_date, price_cents, points, receipt_path, birthday_year,
        paid_with_balance, pay_at_shop)
    values (
      auth.uid(), p_service_id, p_date, v_price,
      -- The service with the birthday discount gives no points, and Thursdays give double points.
      (case when v_birthday_year is null then v_service.points else 0 end + v_companions_points)
        * case when extract(isodow from p_date) = 4 then 2 else 1 end,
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
  insert into public.booking_companions (booking_id, position, service_id)
  select v_id, c.position, c.service_id
  from unnest(p_companion_service_ids) with ordinality as c (service_id, position);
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
  public.create_booking(uuid, date, text, integer, text, boolean, bigint, boolean, uuid[])
  from public, anon;
grant execute on function
  public.create_booking(uuid, date, text, integer, text, boolean, bigint, boolean, uuid[])
  to authenticated;

-- The same as before, with the services of the companions.
drop function public.claim_booking_reminders(date);
create function public.claim_booking_reminders(p_date date)
returns table (
  booking_id uuid, email text, full_name text, service_name text, has_birthday_discount boolean,
  -- Null when it is already paid.
  pay_at_shop_cents integer,
  companion_services text[]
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
    case when c.status = 'pending' then c.price_cents end,
    array(
      select cs.name from public.booking_companions bc
      join public.services cs on cs.id = bc.service_id
      where bc.booking_id = c.id order by bc.position
    )
  from claimed c
  join public.profiles p on p.id = c.customer_id
  join public.services s on s.id = c.service_id;
$$;
revoke execute on function public.claim_booking_reminders(date) from public, anon, authenticated;
grant execute on function public.claim_booking_reminders(date) to service_role;
