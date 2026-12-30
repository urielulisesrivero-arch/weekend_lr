-- The photos of the home page. The file has the id of the photo, and everyone can open it.
create table public.home_photos (
  id uuid primary key,
  -- What the photo shows, for the people who cannot see it.
  alt text not null check (trim(alt) <> '' and length(alt) <= 200),
  -- Deferrable, so one update can swap two of them.
  position integer not null unique deferrable,
  created_at timestamptz not null default now()
);

alter table public.home_photos enable row level security;
revoke all on public.home_photos from anon, authenticated;
grant select on public.home_photos to anon, authenticated;
grant delete on public.home_photos to authenticated;
grant all on public.home_photos to service_role;

create policy "Everyone reads the home photos" on public.home_photos for select using (true);
create policy "Admins delete home photos" on public.home_photos for delete to authenticated
  using ((select private.is_admin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('home', 'home', true, 307200, array['image/jpeg']);

create policy "Admins upload home photos" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'home'
    and name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.jpg$'
    and (select private.is_admin())
  );
-- Supabase has to find a file to delete it.
create policy "Admins find home photos" on storage.objects for select to authenticated
  using (bucket_id = 'home' and (select private.is_admin()));
create policy "Admins delete the files of home photos" on storage.objects for delete to authenticated
  using (bucket_id = 'home' and (select private.is_admin()));

-- Adds a photo at the end, after its file was uploaded.
create function public.add_home_photo(p_id uuid, p_alt text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- Two admins at the same time could go over the limit, or get the same position.
  lock table public.home_photos in share row exclusive mode;
  -- The page has the same number, in MAX_HOME_PHOTOS.
  if (select count(*) from public.home_photos) >= 12 then
    raise exception 'too_many_photos';
  end if;
  if not exists (
    select 1 from storage.objects where bucket_id = 'home' and name = p_id || '.jpg'
  ) then
    raise exception 'photo_missing';
  end if;
  insert into public.home_photos (id, alt, position)
  select p_id, p_alt, coalesce(max(position), 0) + 1 from public.home_photos;
end;
$$;
revoke execute on function public.add_home_photo(uuid, text) from public, anon, authenticated;
grant execute on function public.add_home_photo(uuid, text) to authenticated;

-- Swaps a photo with the one before it, or after it. The first and the last one stay in their place.
create function public.move_home_photo(p_id uuid, p_earlier boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_position integer;
  v_other integer;
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  lock table public.home_photos in share row exclusive mode;
  select position into v_position from public.home_photos where id = p_id;
  if not found then
    raise exception 'photo_not_found';
  end if;
  if p_earlier then
    select max(position) into v_other from public.home_photos where position < v_position;
  else
    select min(position) into v_other from public.home_photos where position > v_position;
  end if;
  if v_other is not null then
    update public.home_photos
    set position = case position when v_position then v_other else v_position end
    where position in (v_position, v_other);
  end if;
end;
$$;
revoke execute on function public.move_home_photo(uuid, boolean) from public, anon, authenticated;
grant execute on function public.move_home_photo(uuid, boolean) to authenticated;
