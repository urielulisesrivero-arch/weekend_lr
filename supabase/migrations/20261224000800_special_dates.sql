-- Single dates with their own hours, such as a Sunday when the shop opens. They replace the
-- usual hours of that weekday. A closed date still wins over a special one.
create table public.special_dates (
  special_on date primary key,
  first_opens time not null,
  first_closes time not null,
  second_opens time,
  second_closes time,
  check ((second_opens is null) = (second_closes is null)),
  check (first_opens < first_closes),
  check (first_closes < second_opens),
  check (second_opens < second_closes)
);

alter table public.special_dates enable row level security;
revoke all on public.special_dates from anon, authenticated;
grant select on public.special_dates to anon, authenticated;
grant insert, delete on public.special_dates to authenticated;
grant all on public.special_dates to service_role;

create policy "Everyone reads special dates" on public.special_dates for select using (true);
create policy "Admins add special dates" on public.special_dates for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins remove special dates" on public.special_dates for delete to authenticated
  using ((select private.is_admin()));

-- Whether a booking for this date is still possible. Today ends at closing time.
create or replace function private.is_open_on(p_date date) returns boolean
language sql stable set search_path = ''
as $$
  select not exists (select 1 from public.closed_dates where closed_on = p_date)
    -- A weekday that is closed has no closing time, and that means the shop is not open.
    and coalesce(p_date + coalesce(
      (select coalesce(second_closes, first_closes) from public.special_dates
       where special_on = p_date),
      (select coalesce(second_closes, first_closes) from public.opening_days
       where weekday = extract(dow from p_date) and open)
    ) > private.shop_now(), false);
$$;
