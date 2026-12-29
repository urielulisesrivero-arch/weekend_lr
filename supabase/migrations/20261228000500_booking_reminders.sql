-- The day before a confirmed booking, its customer gets an email. This is when it was taken to be
-- sent, so nobody gets it twice.
alter table public.bookings add column reminded_at timestamptz;

-- Takes the next bookings of a date to remind. An empty result means that none is left. Only the
-- server calls it, once a day.
create function public.claim_booking_reminders(p_date date)
returns table (
  booking_id uuid, email text, full_name text, service_name text, has_birthday_discount boolean
)
language sql security definer set search_path = ''
as $$
  with claimed as (
    update public.bookings set reminded_at = now()
    where id in (
      select b.id from public.bookings b
      where b.booking_date = p_date and b.status = 'confirmed' and b.reminded_at is null
        and private.opens_on(p_date)
      order by b.created_at, b.id limit 50
      for update skip locked
    )
    returning id, customer_id, service_id, birthday_year
  )
  select c.id, p.email, p.full_name, s.name, c.birthday_year is not null
  from claimed c
  join public.profiles p on p.id = c.customer_id
  join public.services s on s.id = c.service_id;
$$;

revoke execute on function public.claim_booking_reminders(date) from public, anon, authenticated;
grant execute on function public.claim_booking_reminders(date) to service_role;
