-- Money in favor of each customer, or that they owe, with the notes of the admins.
create type public.balance_movement_kind as enum ('booking_returned', 'booking_paid', 'note');

create table public.balance_movements (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  kind public.balance_movement_kind not null default 'note',
  amount_cents integer not null, -- Above zero is in favor of the customer.
  booking_id uuid references public.bookings (id) on delete cascade,
  note text check (length(trim(note)) between 1 and 500),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  constraint balance_movements_note_or_booking
    check ((kind = 'note') = (booking_id is null) and (kind = 'note') = (note is not null)),
  -- Each movement can happen only once per booking.
  unique (booking_id, kind)
);
create index on public.balance_movements (customer_id);

create view public.balances with (security_invoker = true) as
  select customer_id, sum(amount_cents) as balance_cents
  from public.balance_movements group by customer_id;

-- Notes are for the shop, so customers cannot read them. They read their total with a function.
alter table public.balance_movements enable row level security;
revoke all on public.balance_movements, public.balances from anon, authenticated;
grant select on public.balance_movements, public.balances to authenticated;
grant all on public.balance_movements, public.balances to service_role;
create policy "Admins read balances" on public.balance_movements for select to authenticated
  using ((select private.is_admin()));

create function public.get_my_balance() returns bigint
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(amount_cents), 0)::bigint from public.balance_movements
  where customer_id = auth.uid();
$$;
revoke execute on function public.get_my_balance() from public, anon;
grant execute on function public.get_my_balance() to authenticated;

create function public.add_balance_note(p_customer_id uuid, p_amount_cents integer, p_note text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_customer_id) then
    raise exception 'user_not_found';
  end if;
  insert into public.balance_movements (customer_id, amount_cents, note)
  values (p_customer_id, p_amount_cents, coalesce(trim(p_note), ''));
end;
$$;
revoke execute on function public.add_balance_note(uuid, integer, text) from public, anon;
grant execute on function public.add_balance_note(uuid, integer, text) to authenticated;

-- A booking paid with the balance has no receipt.
alter table public.bookings
  add column paid_with_balance boolean not null default false,
  alter column receipt_path drop not null,
  add constraint bookings_receipt_or_balance check (paid_with_balance = (receipt_path is null));

-- The bookings cancelled before this change already promised their payment to the customer.
insert into public.balance_movements (customer_id, kind, amount_cents, booking_id, created_by)
select b.customer_id, 'booking_returned', b.price_cents, b.id, b.reviewed_by
from public.bookings b
where b.status = 'cancelled' and exists (
  select 1 from public.point_movements m where m.booking_id = b.id and m.kind = 'booking_earned'
);

create or replace function private.change_booking_status(
  p_booking_id uuid, p_status public.booking_status
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_booking public.bookings;
begin
  -- The lock makes two people acting at once run one after the other.
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'booking_not_found';
  end if;
  if (v_booking.status, p_status) not in (
    ('pending', 'confirmed'), ('pending', 'rejected'), ('pending', 'cancelled'),
    ('confirmed', 'cancelled'), ('confirmed', 'no_show')
  ) then
    raise exception 'invalid_status_change';
  end if;

  update public.bookings
  set status = p_status, reviewed_at = now(), reviewed_by = auth.uid()
  where id = p_booking_id;

  if p_status = 'confirmed' then
    insert into public.point_movements (customer_id, kind, points, booking_id)
    values (v_booking.customer_id, 'booking_earned', v_booking.points, p_booking_id);
    return;
  end if;

  if v_booking.status = 'confirmed' then
    insert into public.point_movements (customer_id, kind, points, booking_id)
    values (v_booking.customer_id, 'booking_reversed', -v_booking.points, p_booking_id);
  end if;
  -- Money that the shop already has goes back to the balance. A missed booking keeps it.
  if (v_booking.paid_with_balance and p_status in ('cancelled', 'rejected'))
    or (v_booking.status = 'confirmed' and p_status = 'cancelled') then
    insert into public.balance_movements (customer_id, kind, amount_cents, booking_id)
    values (v_booking.customer_id, 'booking_returned', v_booking.price_cents, p_booking_id);
  end if;
  -- The appointment did not happen, so a code marked as used is returned too.
  perform private.refund_redemption(id) from public.redemptions
  where booking_id = p_booking_id and status <> 'refunded';
end;
$$;

drop function public.create_booking(uuid, date, text, integer, text, boolean);

create function public.create_booking(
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
revoke execute on function public.create_booking(uuid, date, text, integer, text, boolean, bigint)
  from public, anon;
grant execute on function public.create_booking(uuid, date, text, integer, text, boolean, bigint)
  to authenticated;
