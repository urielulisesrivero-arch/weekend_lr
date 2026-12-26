-- Admins find an account by its name, phone, or email.

-- Without uppercase letters or accents, so "munoz" finds "Muñoz".
create function private.search_text(p_text text) returns text
language sql immutable set search_path = ''
as $$
  select lower(regexp_replace(normalize(p_text, NFD), '[\u0300-\u036f]', '', 'g'));
$$;

revoke execute on function private.search_text(text) from public, anon;
grant execute on function private.search_text(text) to authenticated;

-- The accounts that have every word. Row-level security still applies, because it runs as the caller.
create function public.search_users(p_words text[]) returns setof public.profiles
language sql stable security invoker set search_path = ''
as $$
  with words as materialized (select private.search_text(word) as word from unnest(p_words) as word)
  select profiles.*
  from public.profiles
  -- Words have no spaces, so none can match the end of one field and the start of the next.
  cross join lateral (
    select private.search_text(concat_ws(' ', full_name, phone, email)) as content offset 0
  ) as account
  where not exists (select 1 from words where strpos(account.content, words.word) = 0);
$$;

revoke execute on function public.search_users(text[]) from public, anon;
grant execute on function public.search_users(text[]) to authenticated;
