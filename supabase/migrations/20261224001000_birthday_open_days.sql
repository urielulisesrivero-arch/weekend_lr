-- The birthday discount covers three open days, starting on the birthday, instead of three days in
-- a row. A birthday on a Friday covers Friday, Saturday and Tuesday.

-- Whether the shop opens on this date, in the past too. `is_open_on` also looks at the time.
create function private.opens_on(p_date date) returns boolean
language sql stable set search_path = ''
as $$
  select not exists (select 1 from public.closed_dates where closed_on = p_date)
    and (
      exists (select 1 from public.special_dates where special_on = p_date)
      or exists (
        select 1 from public.opening_days where weekday = extract(dow from p_date) and open
      )
    );
$$;

-- The year of the birthday whose discount covers this date, or null when none does.
-- The days after a birthday in late December belong to the year before. People born on February 29
-- have their birthday on February 28 in the other years.
create or replace function private.birthday_year(p_birth_date date, p_date date) returns integer
language sql stable set search_path = ''
as $$
  select y from generate_series(
    extract(year from p_date)::integer - 1, extract(year from p_date)::integer
  ) y
  cross join lateral (
    select (
      p_birth_date + make_interval(years => y - extract(year from p_birth_date)::integer)
    )::date as birthday
  ) b
  where birthday <= p_date and private.opens_on(p_date)
    -- Fewer than three open days before this one. The limit stops the count early.
    and (
      select count(*) from (
        select 1 from generate_series(0, p_date - birthday - 1) days
        where private.opens_on(birthday + days) limit 3
      ) open_days
    ) < 3
  order by y desc limit 1;
$$;

-- The days when the caller can book with the birthday discount. The booking page shows 30 days.
create function public.list_birthday_dates() returns setof date
language sql stable security definer set search_path = ''
as $$
  select date from (
    select private.shop_now()::date + days as date from generate_series(0, 29) days
  ) dates
  cross join lateral (
    select private.birthday_year(birth_date, date) as year
    from public.profiles where id = auth.uid()
  ) birthday
  where year is not null and not exists (
    select 1 from public.bookings
    where customer_id = auth.uid() and birthday_year = year
      and status not in ('rejected', 'cancelled')
  )
  order by date;
$$;

revoke execute on function private.opens_on(date) from public, anon, authenticated;
revoke execute on function public.list_birthday_dates() from public, anon;
grant execute on function public.list_birthday_dates() to authenticated;
