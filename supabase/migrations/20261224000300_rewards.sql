-- Customers redeem points for the rewards of the shop, and book with the discount.
create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  points integer not null check (points between 1 and 99999),
  discount_percent integer not null check (discount_percent between 1 and 99)
);
alter table public.rewards enable row level security;
revoke all on public.rewards from anon, authenticated;
grant select, update (points, discount_percent) on public.rewards to authenticated;
grant all on public.rewards to service_role;
create policy "Customers read rewards" on public.rewards for select to authenticated using (true);
create policy "Admins edit rewards" on public.rewards for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

insert into public.rewards (points, discount_percent) values
  (400, 20), (600, 40), (800, 60), (1000, 80);

-- Copied from the reward, so later changes do not alter codes that were already given.
alter table public.redemptions
  add column discount_percent integer not null check (discount_percent between 1 and 99);

-- Whole pesos. `discountedPrice` in the app must give the same result.
create function private.discounted_price(p_price_cents integer, p_percent integer) returns integer
language sql immutable set search_path = ''
as $$
  select (round(p_price_cents::numeric * (100 - p_percent) / 10000) * 100)::integer;
$$;
revoke execute on function private.discounted_price(integer, integer)
  from public, anon, authenticated;

drop function public.redeem_points(integer, uuid);

-- Customers send the reward they saw, because an admin can change it at any moment.
create function public.redeem_reward(
  p_reward_id uuid, p_points integer, p_discount_percent integer
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  c_alphabet constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  v_constraint text;
  v_code text;
  v_id uuid;
begin
  -- The lock stops two requests from spending the same points.
  perform 1 from public.profiles where id = auth.uid() and active for update;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform 1 from public.rewards
  where id = p_reward_id and points = p_points and discount_percent = p_discount_percent;
  if not found then
    raise exception 'reward_changed';
  end if;
  if p_points > (
    select coalesce(sum(points), 0) from public.point_movements where customer_id = auth.uid()
  ) then
    raise exception 'not_enough_points';
  end if;

  loop
    -- Random UUIDs come from a secure source, so codes cannot be predicted.
    select string_agg(
      substr(c_alphabet, 1 + ('x' || substr(md5(gen_random_uuid()::text), 1, 7))::bit(28)::int % 36, 1),
      ''
    ) into v_code from generate_series(1, 5);
    begin
      insert into public.redemptions (customer_id, code, points, discount_percent)
      values (auth.uid(), v_code, p_points, p_discount_percent) returning id into v_id;
      exit;
    exception when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint <> 'redemptions_code_key' then
        raise;
      end if;
    end;
  end loop;

  insert into public.point_movements (customer_id, kind, points, redemption_id)
  values (auth.uid(), 'redeemed', -p_points, v_id);
  return v_code;
end;
$$;
revoke execute on function public.redeem_reward(uuid, integer, integer) from public, anon;
grant execute on function public.redeem_reward(uuid, integer, integer) to authenticated;

drop function public.create_booking(uuid, date, text, integer);

create function public.create_booking(
  p_service_id uuid, p_date date, p_receipt_path text, p_price_cents integer,
  p_redemption_code text default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_service public.services;
  v_redemption public.redemptions;
  v_price integer;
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

  insert into public.bookings
    (customer_id, service_id, booking_date, price_cents, points, receipt_path)
  values (
    auth.uid(), p_service_id, p_date, v_price,
    -- Thursdays give double points.
    v_service.points * case when extract(isodow from p_date) = 4 then 2 else 1 end,
    p_receipt_path
  ) returning id into v_id;
  update public.redemptions set status = 'used', booking_id = v_id where id = v_redemption.id;
  return v_id;
end;
$$;
revoke execute on function public.create_booking(uuid, date, text, integer, text)
  from public, anon;
grant execute on function public.create_booking(uuid, date, text, integer, text) to authenticated;
