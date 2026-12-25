-- Missions give extra points to customers who book and pay a number of times in a period, or who
-- do something that an admin approves.
create type public.mission_period as enum ('day', 'week', 'month', 'once');
alter type public.point_movement_kind add value 'mission_earned';
alter type public.point_movement_kind add value 'mission_reversed';

create type public.mission_request_status as enum ('pending', 'approved', 'rejected');

create table public.missions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  -- Paid bookings to reach, or null when the customer asks and an admin approves.
  goal integer check (goal between 1 and 99),
  points integer not null check (points between 1 and 99999),
  period public.mission_period not null,
  active boolean not null default true,
  -- Only bookings made since then count, so a new mission gives nothing for the past. Suggested
  -- missions have infinity until an admin activates them.
  counts_from timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.mission_awards (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions (id),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  period_start date not null,
  -- Copied from the mission, so later changes do not alter points that were already given.
  period public.mission_period not null,
  goal integer,
  points integer not null,
  counts_from timestamptz not null,
  created_at timestamptz not null default now(),
  reversed_at timestamptz
);
create index on public.mission_awards (customer_id);
-- A mission gives points once per period, unless they were taken back or the mission started again.
create unique index mission_awards_once on public.mission_awards
  (customer_id, mission_id, counts_from, period_start) where (reversed_at is null);

-- What customers say they did, for the missions that an admin approves.
create table public.mission_requests (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions (id),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  period_start date not null,
  -- Copied from the mission, so the customer gets the points that they saw.
  period public.mission_period not null,
  points integer not null,
  counts_from timestamptz not null,
  status public.mission_request_status not null default 'pending',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null
);
create index on public.mission_requests (customer_id);
create unique index mission_requests_one_pending on public.mission_requests
  (customer_id, mission_id, counts_from, period_start) where (status = 'pending');

alter table public.point_movements
  add column mission_award_id uuid references public.mission_awards (id) on delete cascade,
  drop constraint point_movements_check,
  add constraint point_movements_one_source
    check (num_nonnulls(booking_id, redemption_id, mission_award_id) = 1),
  add unique (mission_award_id, kind);

alter table public.missions enable row level security;
alter table public.mission_awards enable row level security;
alter table public.mission_requests enable row level security;
revoke all on public.missions, public.mission_awards, public.mission_requests from anon, authenticated;
grant select, insert (name, goal, points, period), update (name, goal, points, period, active)
  on public.missions to authenticated;
grant select on public.mission_awards, public.mission_requests to authenticated;
grant all on public.missions, public.mission_awards, public.mission_requests to service_role;
create policy "Admins read missions" on public.missions for select to authenticated
  using ((select private.is_admin()));
create policy "Admins add missions" on public.missions for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins edit missions" on public.missions for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Read own awards, or all as admin" on public.mission_awards
  for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.is_admin()));

create policy "Read own requests, or all as admin" on public.mission_requests
  for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.is_admin()));

-- The first day of the period of a date. Weeks start on Monday.
create function private.mission_period_start(p_period public.mission_period, p_date date)
returns date
language sql immutable set search_path = ''
as $$
  select case p_period
    when 'once' then '-infinity'::date
    else date_trunc(p_period::text, p_date::timestamp)::date
  end;
$$;

-- Birthday bookings give no points, so they do not count either.
create function private.count_mission_bookings(
  p_customer_id uuid, p_period public.mission_period, p_period_start date,
  p_counts_from timestamptz
) returns integer
language sql stable set search_path = ''
as $$
  select count(*)::integer from public.bookings
  where customer_id = p_customer_id and status = 'confirmed' and birthday_year is null
    and created_at >= p_counts_from
    and private.mission_period_start(p_period, booking_date) = p_period_start;
$$;

-- Takes back the points of the missions that are no longer met on this date, or gives the points of
-- the ones that are met. Callers lock the profile of the customer first.
create function private.reverse_missions(p_customer_id uuid, p_date date) returns void
language plpgsql set search_path = ''
as $$
begin
  with reversed as (
    update public.mission_awards a set reversed_at = now()
    from public.missions m
    where m.id = a.mission_id and a.customer_id = p_customer_id and a.reversed_at is null
      and a.period_start = private.mission_period_start(a.period, p_date)
      -- When the goal is easier now, the easier one is enough to keep the points.
      and private.count_mission_bookings(a.customer_id, a.period, a.period_start, a.counts_from)
        < case when m.counts_from = a.counts_from then least(a.goal, m.goal) else a.goal end
    returning a.id, a.points
  )
  insert into public.point_movements (customer_id, kind, points, mission_award_id)
  select p_customer_id, 'mission_reversed', -points, id from reversed;
end;
$$;

create function private.earn_missions(p_customer_id uuid, p_date date) returns void
language plpgsql set search_path = ''
as $$
begin
  with earned as (
    insert into public.mission_awards
      (mission_id, customer_id, period_start, period, goal, points, counts_from)
    select m.id, p_customer_id, s.period_start, m.period, m.goal, m.points, m.counts_from
    from public.missions m
    cross join lateral (
      select private.mission_period_start(m.period, p_date) as period_start
    ) s
    where m.active and m.goal <= private.count_mission_bookings(
      p_customer_id, m.period, s.period_start, m.counts_from
    )
    on conflict (customer_id, mission_id, counts_from, period_start) where (reversed_at is null)
      do nothing
    returning id, points
  )
  insert into public.point_movements (customer_id, kind, points, mission_award_id)
  select p_customer_id, 'mission_earned', points, id from earned;
end;
$$;

-- A mission that is met or repeats in another way starts again. A suggested one starts when an
-- admin activates it.
create function private.restart_mission() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.counts_from < 'infinity' or new.active then
    new.counts_from := now();
  end if;
  return new;
end;
$$;
create trigger restart_mission before update on public.missions
  for each row when (
    old.period <> new.period or (old.goal is null) <> (new.goal is null)
    or old.counts_from = 'infinity'
  )
  execute function private.restart_mission();

-- An easier goal, or a mission that is active again, can already be complete for some customers.
create function private.award_changed_mission() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_booking record;
begin
  for v_booking in
    -- One date of each period is enough, because the whole period is counted.
    select distinct on (customer_id, private.mission_period_start(new.period, booking_date))
      customer_id, booking_date
    from public.bookings
    where status = 'confirmed' and created_at >= new.counts_from
      and booking_date >= private.mission_period_start(new.period, private.shop_now()::date)
    order by customer_id, private.mission_period_start(new.period, booking_date)
  loop
    perform 1 from public.profiles where id = v_booking.customer_id for no key update;
    perform private.earn_missions(v_booking.customer_id, v_booking.booking_date);
  end loop;
  return null;
end;
$$;
create trigger award_changed_mission after update on public.missions
  for each row when (new.active and (not old.active or new.goal < old.goal))
  execute function private.award_changed_mission();

revoke execute on function
  private.mission_period_start(public.mission_period, date),
  private.count_mission_bookings(uuid, public.mission_period, date, timestamptz),
  private.reverse_missions(uuid, date), private.earn_missions(uuid, date),
  private.restart_mission(), private.award_changed_mission()
from public, anon, authenticated;

-- The active missions, with what the customer did in the current period.
create function public.list_my_missions()
returns table (
  id uuid, name text, goal integer, points integer, period public.mission_period,
  progress integer, completed boolean, requested boolean
)
language sql stable security definer set search_path = ''
as $$
  select m.id, m.name, m.goal, m.points, m.period,
    case when m.goal is null then 0 else least(m.goal,
      private.count_mission_bookings(auth.uid(), m.period, s.period_start, m.counts_from)) end,
    exists (
      select 1 from public.mission_awards a
      where a.mission_id = m.id and a.customer_id = auth.uid() and a.reversed_at is null
        and a.counts_from = m.counts_from and a.period_start = s.period_start
    ),
    exists (
      select 1 from public.mission_requests r
      where r.mission_id = m.id and r.customer_id = auth.uid() and r.status = 'pending'
        and r.counts_from = m.counts_from and r.period_start = s.period_start
    )
  from public.missions m
  cross join lateral (
    select private.mission_period_start(m.period, private.shop_now()::date) as period_start
  ) s
  where m.active and private.is_active_user()
  order by m.created_at, m.id;
$$;
revoke execute on function public.list_my_missions() from public, anon;
grant execute on function public.list_my_missions() to authenticated;

create function public.request_mission(p_mission_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_mission public.missions;
  v_period_start date;
begin
  if not private.is_active_user() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into v_mission from public.missions
  where id = p_mission_id and active and goal is null;
  if not found then
    raise exception 'mission_not_available';
  end if;
  v_period_start := private.mission_period_start(v_mission.period, private.shop_now()::date);
  -- The lock stops an admin from approving another request of the customer in the meantime.
  perform 1 from public.profiles where id = auth.uid() for no key update;
  if exists (
    select 1 from public.mission_awards
    where mission_id = p_mission_id and customer_id = auth.uid() and reversed_at is null
      and counts_from = v_mission.counts_from and period_start = v_period_start
  ) then
    raise exception 'mission_already_completed';
  end if;
  insert into public.mission_requests
    (mission_id, customer_id, period_start, period, points, counts_from)
  values (p_mission_id, auth.uid(), v_period_start, v_mission.period, v_mission.points,
    v_mission.counts_from)
  on conflict (customer_id, mission_id, counts_from, period_start) where (status = 'pending')
    do nothing;
end;
$$;

create function public.review_mission_request(p_request_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_request public.mission_requests;
  v_award_id uuid;
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- The same lock as a new request of the customer, and before any other.
  perform 1 from public.profiles
  where id = (select customer_id from public.mission_requests where id = p_request_id)
  for no key update;
  update public.mission_requests
  set status = case when p_approve then 'approved' else 'rejected' end
      ::public.mission_request_status,
    reviewed_at = now(), reviewed_by = auth.uid()
  where id = p_request_id and status = 'pending'
  returning * into v_request;
  if not found then
    raise exception 'request_not_pending';
  end if;
  if not p_approve then
    return;
  end if;
  insert into public.mission_awards
    (mission_id, customer_id, period_start, period, points, counts_from)
  values (v_request.mission_id, v_request.customer_id, v_request.period_start, v_request.period,
    v_request.points, v_request.counts_from)
  returning id into v_award_id;
  insert into public.point_movements (customer_id, kind, points, mission_award_id)
  values (v_request.customer_id, 'mission_earned', v_request.points, v_award_id);
end;
$$;
revoke execute on function
  public.request_mission(uuid), public.review_mission_request(uuid, boolean)
from public, anon;
grant execute on function
  public.request_mission(uuid), public.review_mission_request(uuid, boolean)
to authenticated;

-- Suggestions for the shop. Customers see them when an admin activates them.
insert into public.missions (name, goal, points, period, active, counts_from, created_at) values
  ('Reserva y paga tu primer turno', 1, 50, 'once', false, 'infinity', now()),
  ('Reserva y paga 3 turnos en el mes', 3, 75, 'month', false, 'infinity', now() + interval '1 ms'),
  ('Llega a los 10 turnos pagados', 10, 200, 'once', false, 'infinity', now() + interval '2 ms'),
  ('Trae a un amigo que pague su primer turno', null, 100, 'month', false, 'infinity',
    now() + interval '3 ms');

-- The same as before, and it also updates the missions.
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
  ) then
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
