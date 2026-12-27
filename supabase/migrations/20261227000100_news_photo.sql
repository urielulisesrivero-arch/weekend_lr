-- A message can have one photo. Emails load it without a session, so its address is public. The
-- file has the id of the message, and nobody can replace it after it was sent.
alter table public.news_messages
  -- What the photo shows. Null when the message has no photo.
  add column photo_alt text check (trim(photo_alt) <> '' and length(photo_alt) <= 200);
grant insert (photo_alt) on public.news_messages to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('news', 'news', true, 819200, array['image/jpeg']);

create policy "Admins upload news photos" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'news'
    and name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.jpg$'
    and (select private.is_admin())
  );

-- The same as before, with the photo.
drop function public.list_news_messages();
create function public.list_news_messages()
returns table (
  id uuid, subject text, body text, photo_alt text, created_at timestamptz,
  sent integer, unconfirmed integer, pending integer
)
language sql stable security definer set search_path = ''
as $$
  select m.id, m.subject, m.body, m.photo_alt, m.created_at,
    (select count(*) from public.news_deliveries d
     where d.message_id = m.id and d.sent_at is not null)::integer,
    (select count(*) from public.news_deliveries d
     where d.message_id = m.id and d.sent_at is null)::integer,
    (select count(*) from private.pending_news(m))::integer
  from public.news_messages m
  where private.is_admin()
  order by m.created_at desc limit 20;
$$;
revoke execute on function public.list_news_messages() from public, anon, authenticated;
grant execute on function public.list_news_messages() to authenticated;
