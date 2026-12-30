-- The admins can add customers who do not use the site, and record what they had done each time they
-- came. They have points and missions like the others, but no account: nobody can sign in as them.
alter table public.profiles
  -- The same as the id, or null without an account.
  add column account_id uuid unique references auth.users (id) on delete cascade,
  alter column email drop not null,
  alter column phone drop not null,
  alter column birth_date drop not null;
update public.profiles set account_id = id;
alter table public.profiles
  drop constraint profiles_id_fkey,
  add constraint profiles_account check (
    case when account_id is null then email is null and role = 'customer'
    else account_id = id and num_nulls(email, phone, birth_date) = 0 end
  );

create or replace function private.create_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, account_id, full_name, phone, email, birth_date, news_accepted_at)
  values (
    new.id,
    new.id,
    trim(new.raw_user_meta_data ->> 'full_name'),
    new.raw_user_meta_data ->> 'phone',
    new.email,
    (new.raw_user_meta_data ->> 'birth_date')::date,
    case when new.raw_user_meta_data ->> 'accepts_news' = 'true' then now() end
  );
  return new;
end;
$$;

create or replace function private.save_admin_changes() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_item text := tg_argv[0];
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_row jsonb := coalesce(v_old, v_new);
  -- Whoever deletes their own account is no longer there.
  v_admin uuid := case when tg_op = 'DELETE' then nullif(auth.uid(), (v_row ->> 'id')::uuid)
    else auth.uid() end;
  v_name text := case v_item
    when 'reward' then v_row ->> 'points' when 'account' then null else v_row ->> 'name' end;
begin
  if tg_op = 'UPDATE' then
    insert into public.admin_changes
      (changed_by, item, action, item_name, account_id, field, old_value, new_value)
    select v_admin, v_item, 'changed', v_name,
      case when v_item = 'account' then (v_row ->> 'id')::uuid end,
      field, v_old ->> field, v_new ->> field
    from unnest(tg_argv[1:]) field
    where v_old ->> field is distinct from v_new ->> field;
  else
    insert into public.admin_changes (changed_by, item, action, item_name, account_id)
    values (
      v_admin, v_item, case tg_op when 'INSERT' then 'added' else 'deleted' end, v_name,
      case when v_item = 'account' and tg_op = 'INSERT' then (v_row ->> 'id')::uuid end
    );
  end if;
  return null;
end;
$$;
create trigger save_added_customer after insert on public.profiles
  for each row when (new.account_id is null)
  execute function private.save_admin_changes('account');

-- The same as before, and it also deletes the customers without an account.
create or replace function public.erase_customer(p_user_id uuid) returns void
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
  -- The ones without an account are only here.
  delete from public.profiles where id = p_user_id;
end;
$$;

-- What `redeem_reward` did, for any customer.
create function private.redeem_for(
  p_customer_id uuid, p_reward_id uuid, p_points integer, p_discount_percent integer
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  -- Without O and 0, I, L and 1, B, V and 8, S and 5, and Z and 2.
  c_alphabet constant text := 'ACDEFGHJKMNPQRTUWXY34679';
  v_constraint text;
  v_code text;
  v_id uuid;
begin
  -- The lock stops two requests from spending the same points.
  perform 1 from public.profiles where id = p_customer_id and active for update;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform 1 from public.rewards
  where id = p_reward_id and points = p_points and discount_percent = p_discount_percent;
  if not found then
    raise exception 'reward_changed';
  end if;
  if p_points > (
    select coalesce(sum(points), 0) from public.point_movements where customer_id = p_customer_id
  ) then
    raise exception 'not_enough_points';
  end if;

  loop
    -- Random UUIDs come from a secure source, so codes cannot be predicted.
    select string_agg(
      substr(
        c_alphabet,
        1 + ('x' || substr(md5(gen_random_uuid()::text), 1, 7))::bit(28)::int % length(c_alphabet),
        1
      ),
      ''
    ) into v_code from generate_series(1, 5);
    begin
      insert into public.redemptions (customer_id, code, points, discount_percent)
      values (p_customer_id, v_code, p_points, p_discount_percent) returning id into v_id;
      exit;
    exception when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint <> 'redemptions_code_key' then
        raise;
      end if;
    end;
  end loop;

  insert into public.point_movements (customer_id, kind, points, redemption_id)
  values (p_customer_id, 'redeemed', -p_points, v_id);
  return v_code;
end;
$$;
revoke execute on function private.redeem_for(uuid, uuid, integer, integer)
  from public, anon, authenticated;

create or replace function public.redeem_reward(
  p_reward_id uuid, p_points integer, p_discount_percent integer
) returns text
language sql security definer set search_path = ''
as $$
  select private.redeem_for(auth.uid(), p_reward_id, p_points, p_discount_percent);
$$;

-- What `create_booking` did, for any customer. The balance is always the one of whoever calls it.
create function private.book(
  p_customer_id uuid, p_visit boolean,
  p_service_id uuid, p_date date, p_receipt_path text, p_price_cents integer,
  p_redemption_code text, p_birthday boolean,
  -- Pays with the balance. It is the amount the customer saw, or null to pay with a transfer.
  p_balance_cents bigint,
  p_pay_at_shop boolean,
  -- The service of each other person who comes with the customer.
  p_companion_service_ids uuid[]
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
  -- The customer of a visit already came, so it does not matter if the shop closed since then.
  if not p_visit then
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
  end if;
  -- The lock stops two bookings from using the same money. It goes before the one of the code, as in
  -- change_booking_status, because in another order the two could wait for each other.
  perform 1 from public.profiles where id = p_customer_id for no key update;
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
      and name like p_customer_id::text || '/%'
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
    from public.profiles where id = p_customer_id;
    if v_birthday_year is null then
      raise exception 'birthday_not_available';
    end if;
    v_price := private.discounted_price(v_price, 50);
  end if;
  if p_redemption_code is not null then
    -- The lock stops two bookings from using the same code.
    select * into v_redemption from public.redemptions
    where code = p_redemption_code and customer_id = p_customer_id and status = 'active'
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
      p_customer_id, p_service_id, p_date, v_price,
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
    values (p_customer_id, 'booking_paid', -v_price, v_id);
  end if;
  update public.redemptions set status = 'used', booking_id = v_id where id = v_redemption.id;
  return v_id;
end;
$$;
revoke execute on function private.book(uuid, boolean, uuid, date, text, integer, text, boolean, bigint, boolean, uuid[])
  from public, anon, authenticated;

create or replace function public.create_booking(
  p_service_id uuid, p_date date, p_receipt_path text, p_price_cents integer,
  p_redemption_code text default null, p_birthday boolean default false,
  p_balance_cents bigint default null,
  p_pay_at_shop boolean default false,
  p_companion_service_ids uuid[] default '{}'
) returns uuid
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_active_user() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return private.book(
    auth.uid(), false, p_service_id, p_date, p_receipt_path, p_price_cents, p_redemption_code,
    p_birthday, p_balance_cents, p_pay_at_shop, p_companion_service_ids
  );
end;
$$;

-- Adds a customer without an account, or changes the one with this id. Returns the id.
create function public.save_customer(
  p_id uuid, p_full_name text, p_phone text, p_birth_date date
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := p_id;
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_birth_date > private.shop_now()::date then
    raise exception 'invalid_birth_date';
  end if;
  if p_id is null then
    insert into public.profiles (id, full_name, phone, birth_date)
    values (gen_random_uuid(), trim(p_full_name), p_phone, p_birth_date) returning id into v_id;
  else
    -- The others change their own name and phone.
    update public.profiles
    set full_name = trim(p_full_name), phone = p_phone, birth_date = p_birth_date
    where id = p_id and account_id is null;
    if not found then
      raise exception 'user_not_found';
    end if;
  end if;
  return v_id;
end;
$$;

-- Records that a customer without an account came today and paid. It is a confirmed booking, so the
-- points, the missions, and the sales are the same as always. The reward is null without a discount.
create function public.add_visit(
  p_customer_id uuid, p_service_id uuid, p_price_cents integer, p_birthday boolean default false,
  p_reward_id uuid default null, p_reward_points integer default null,
  p_reward_percent integer default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_code text;
  v_id uuid;
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- The missions go before the profile, the same order as in `change_booking_status`.
  perform 1 from public.missions order by id for share;
  perform 1 from public.profiles where id = p_customer_id and account_id is null for update;
  if not found then
    raise exception 'user_not_found';
  end if;
  if p_reward_id is not null then
    v_code := private.redeem_for(p_customer_id, p_reward_id, p_reward_points, p_reward_percent);
  end if;
  v_id := private.book(
    p_customer_id, true, p_service_id, private.shop_now()::date, null, p_price_cents, v_code,
    p_birthday, null, true, '{}'
  );
  perform private.change_booking_status(v_id, 'confirmed');
  return v_id;
end;
$$;

-- Takes back a visit that was recorded by mistake. It stays in the history as rejected. Unlike a
-- cancelled booking, it leaves no money in favor, because that payment never happened.
create function public.remove_visit(p_booking_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform 1 from public.bookings b
  join public.profiles p on p.id = b.customer_id and p.account_id is null
  where b.id = p_booking_id and b.status = 'confirmed' for update of b;
  if not found then
    raise exception 'visit_not_found';
  end if;
  perform private.change_booking_status(p_booking_id, 'cancelled');
  delete from public.balance_movements
  where booking_id = p_booking_id and kind = 'booking_returned';
  update public.bookings set status = 'rejected', rejection_reason = 'Se cargó por error.'
  where id = p_booking_id;
end;
$$;

revoke execute on function
  public.save_customer(uuid, text, text, date),
  public.add_visit(uuid, uuid, integer, boolean, uuid, integer, integer),
  public.remove_visit(uuid)
  from public, anon;
grant execute on function
  public.save_customer(uuid, text, text, date),
  public.add_visit(uuid, uuid, integer, boolean, uuid, integer, integer),
  public.remove_visit(uuid)
  to authenticated;
