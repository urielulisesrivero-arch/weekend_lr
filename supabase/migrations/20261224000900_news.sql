-- Customers choose whether the shop can send them news and promotions by email.
alter table public.profiles
  add column news_accepted_at timestamptz, -- When they accepted, or null if they do not want them.
  -- Goes in the link of every email: /unsubscribe?token=<unsubscribe_token>
  add column unsubscribe_token uuid not null unique default gen_random_uuid();

create or replace function private.create_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone, email, birth_date, news_accepted_at)
  values (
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

create function public.set_own_news(p_accept boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  -- Accepting twice keeps the first date.
  update public.profiles
  set news_accepted_at = case when p_accept then coalesce(news_accepted_at, now()) end
  where id = auth.uid() and active;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
end;
$$;

-- Works without signing in, because the token identifies the person. It can only unsubscribe.
create function public.unsubscribe_from_news(p_token uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles set news_accepted_at = null where unsubscribe_token = p_token;
  if not found then
    raise exception 'invalid_token';
  end if;
end;
$$;

revoke execute on function
  public.set_own_news(boolean), public.unsubscribe_from_news(uuid)
from public, anon;
grant execute on function public.set_own_news(boolean) to authenticated;
grant execute on function public.unsubscribe_from_news(uuid) to anon, authenticated;
