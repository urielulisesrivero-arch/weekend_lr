-- News that admins send by email, and the birthday email. Only customers who accepted get them.
create table public.news_messages (
  id uuid primary key, -- Chosen before sending, so sending the same form twice does nothing new.
  subject text not null check (trim(subject) <> '' and length(subject) <= 150),
  body text not null check (trim(body) <> '' and length(body) <= 5000),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null
);

-- One row for each email. It is added before the email is sent, so nobody can get it twice.
create table public.news_deliveries (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  message_id uuid references public.news_messages (id) on delete cascade,
  birthday_year integer, -- The year of the birthday, for a birthday email.
  batch_id uuid not null, -- The emails sent in the same request.
  claimed_at timestamptz not null default now(),
  sent_at timestamptz, -- When the email service took it, or null if it did not confirm it.
  check (num_nonnulls(message_id, birthday_year) = 1),
  unique (message_id, customer_id),
  unique (customer_id, birthday_year)
);
create index on public.news_deliveries (batch_id);

alter table public.news_messages enable row level security;
alter table public.news_deliveries enable row level security;
revoke all on public.news_messages, public.news_deliveries from anon, authenticated;
grant select, insert (id, subject, body) on public.news_messages to authenticated;
grant select, delete, update (sent_at) on public.news_deliveries to authenticated;
grant all on public.news_messages, public.news_deliveries to service_role;

create policy "Admins read messages" on public.news_messages for select to authenticated
  using ((select private.is_admin()));
create policy "Admins write messages" on public.news_messages for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins read deliveries" on public.news_deliveries for select to authenticated
  using ((select private.is_admin()));
create policy "Admins mark deliveries as sent" on public.news_deliveries for update
  to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
-- Only when the email service refused them. An email that was sent cannot be sent again.
create policy "Admins release deliveries" on public.news_deliveries for delete to authenticated
  using ((select private.is_admin()) and sent_at is null);

create function private.receives_news(p_profile public.profiles) returns boolean
language sql immutable set search_path = ''
as $$
  select p_profile.active and p_profile.role = 'customer' and p_profile.news_accepted_at is not null;
$$;

create function public.count_news_recipients() returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from public.profiles p
  where private.is_admin() and private.receives_news(p);
$$;

-- The customers who still have to get this message. People who accepted later do not get it. After a
-- week nobody does, because the news may be old: a reactivated account would be missing again.
create function private.pending_news(p_message public.news_messages) returns setof public.profiles
language sql stable set search_path = ''
as $$
  select p.* from public.profiles p
  where private.receives_news(p) and p.news_accepted_at <= p_message.created_at
    and p_message.created_at > now() - interval '7 days'
    and not exists (
      select 1 from public.news_deliveries d
      where d.message_id = p_message.id and d.customer_id = p.id
    );
$$;

-- Takes the next customers of a message. An empty result means that nobody is left.
create function public.claim_news_batch(p_message_id uuid)
returns table (delivery_id uuid, batch_id uuid, email text, full_name text, unsubscribe_token uuid)
language plpgsql security definer set search_path = ''
as $$
declare
  v_message public.news_messages;
  v_batch uuid := gen_random_uuid();
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- The lock makes two admins who send at once take different customers.
  select * into v_message from public.news_messages m where m.id = p_message_id for update;
  if not found then
    raise exception 'message_not_found';
  end if;
  return query
    with claimed as (
      insert into public.news_deliveries as d (customer_id, message_id, batch_id)
      select p.id, p_message_id, v_batch
      from private.pending_news(v_message) p order by p.id limit 50
      returning d.id, d.customer_id
    )
    select c.id, v_batch, p.email, p.full_name, p.unsubscribe_token
    from claimed c join public.profiles p on p.id = c.customer_id;
end;
$$;

-- Takes the next customers whose birthday is today. People born on February 29 have it on
-- February 28 in the other years. Only the server calls it, once a day.
create function public.claim_birthday_batch()
returns table (delivery_id uuid, batch_id uuid, email text, full_name text, unsubscribe_token uuid)
language sql security definer set search_path = ''
as $$
  with today as (
    select private.shop_now()::date as date, gen_random_uuid() as batch
  ), claimed as (
    insert into public.news_deliveries as d (customer_id, birthday_year, batch_id)
    select p.id, extract(year from t.date)::integer, t.batch
    from public.profiles p cross join today t
    where private.receives_news(p)
      and (p.birth_date + make_interval(
        years => (extract(year from t.date) - extract(year from p.birth_date))::integer
      ))::date = t.date
      and not exists (
        select 1 from public.news_deliveries o
        where o.customer_id = p.id and o.birthday_year = extract(year from t.date)
      )
    order by p.id limit 50
    on conflict do nothing
    returning d.id, d.batch_id, d.customer_id
  )
  select c.id, c.batch_id, p.email, p.full_name, p.unsubscribe_token
  from claimed c join public.profiles p on p.id = c.customer_id;
$$;

-- The latest messages, with how many people got each one.
create function public.list_news_messages()
returns table (
  id uuid, subject text, body text, created_at timestamptz,
  sent integer, unconfirmed integer, pending integer
)
language sql stable security definer set search_path = ''
as $$
  select m.id, m.subject, m.body, m.created_at,
    (select count(*) from public.news_deliveries d
     where d.message_id = m.id and d.sent_at is not null)::integer,
    (select count(*) from public.news_deliveries d
     where d.message_id = m.id and d.sent_at is null)::integer,
    (select count(*) from private.pending_news(m))::integer
  from public.news_messages m
  where private.is_admin()
  order by m.created_at desc limit 20;
$$;

revoke execute on function
  private.receives_news(public.profiles), private.pending_news(public.news_messages)
from public, anon, authenticated;
revoke execute on function
  public.count_news_recipients(), public.claim_news_batch(uuid), public.claim_birthday_batch(),
  public.list_news_messages()
from public, anon, authenticated;
grant execute on function
  public.count_news_recipients(), public.claim_news_batch(uuid), public.list_news_messages()
to authenticated;
grant execute on function public.claim_birthday_batch() to service_role;
