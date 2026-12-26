-- News and birthday emails only go to accounts that confirmed their email. Anyone can register the
-- email of another person, who never asked for them.

-- When this customer started to receive news: they accepted them and confirmed their email. Null if
-- they do not receive them.
create function private.receives_news_since(p_profile public.profiles) returns timestamptz
language sql stable set search_path = ''
as $$
  select greatest(p_profile.news_accepted_at, u.email_confirmed_at)
  from auth.users u
  where u.id = p_profile.id and u.email_confirmed_at is not null
    and p_profile.active and p_profile.role = 'customer' and p_profile.news_accepted_at is not null;
$$;
revoke execute on function private.receives_news_since(public.profiles)
from public, anon, authenticated;

-- The functions that count and take the recipients call these two.
create or replace function private.receives_news(p_profile public.profiles) returns boolean
language sql stable set search_path = ''
as $$
  select private.receives_news_since(p_profile) is not null;
$$;

create or replace function private.pending_news(p_message public.news_messages)
returns setof public.profiles
language sql stable set search_path = ''
as $$
  select p.* from public.profiles p
  where private.receives_news_since(p) <= p_message.created_at
    and p_message.created_at > now() - interval '7 days'
    and not exists (
      select 1 from public.news_deliveries d
      where d.message_id = p_message.id and d.customer_id = p.id
    );
$$;
