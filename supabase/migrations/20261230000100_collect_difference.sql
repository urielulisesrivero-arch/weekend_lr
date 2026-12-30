-- A customer can book with less money in favor than the price, and pays the rest at the shop. Now the
-- booking says how much that was, and an admin records the payment without writing the amount.
alter type public.balance_movement_kind add value 'booking_collected';

-- What is still to pay at the shop. Only the last booking of a customer with the balance can have it,
-- because booking with the balance needs money in favor, which already covered the earlier ones.
alter table public.bookings
  add column balance_due_cents integer not null default 0 check (balance_due_cents >= 0);

-- The bookings from before follow the same rule.
update public.bookings b set balance_due_cents = -m.total
from (
  select distinct on (customer_id) booking_id, total
  from (
    select id, customer_id, booking_id, kind, created_at, sum(amount_cents) over (
      partition by customer_id order by created_at, id
    ) as total
    from public.balance_movements
  ) movements
  where kind = 'booking_paid'
  order by customer_id, created_at desc, id desc
) m
where m.booking_id = b.id and m.total < 0;

-- create_booking locks the customer, so the balance is the one that this booking left.
create function private.save_balance_due() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.bookings set balance_due_cents = 0
  where customer_id = new.customer_id and balance_due_cents > 0;
  update public.bookings set balance_due_cents = greatest(0, -(
    select sum(amount_cents) from public.balance_movements where customer_id = new.customer_id
  ))
  where id = new.booking_id;
  return new;
end;
$$;
revoke execute on function private.save_balance_due() from public, anon, authenticated;
create trigger save_balance_due after insert on public.balance_movements
  for each row when (new.kind = 'booking_paid')
  execute function private.save_balance_due();

-- `p_amount_cents` is the amount that the admin saw, because the balance may have changed since.
create function public.collect_booking_difference(p_booking_id uuid, p_amount_cents integer)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_balance bigint;
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- The same order of locks as in change_booking_status.
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'booking_not_found';
  end if;
  perform 1 from public.profiles where id = v_booking.customer_id for no key update;
  if v_booking.status not in ('pending', 'confirmed') then
    raise exception 'nothing_to_collect';
  end if;
  select coalesce(sum(amount_cents), 0) into v_balance
  from public.balance_movements where customer_id = v_booking.customer_id;
  -- A note or another payment may have already covered a part. amountToCollect in balance.ts does the
  -- same for the page.
  if least(v_booking.balance_due_cents, -v_balance) <= 0 then
    raise exception 'nothing_to_collect';
  end if;
  if p_amount_cents is distinct from least(v_booking.balance_due_cents, -v_balance) then
    raise exception 'amount_changed';
  end if;
  insert into public.balance_movements (customer_id, kind, amount_cents, booking_id)
  values (v_booking.customer_id, 'booking_collected', p_amount_cents, p_booking_id);
  update public.bookings set balance_due_cents = 0 where id = p_booking_id;
end;
$$;
revoke execute on function public.collect_booking_difference(uuid, integer) from public, anon;
grant execute on function public.collect_booking_difference(uuid, integer) to authenticated;
