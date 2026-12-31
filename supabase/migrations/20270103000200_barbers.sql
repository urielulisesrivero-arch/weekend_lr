-- Who works at the shop, for the home page. It is only a presentation: customers book a day, not a
-- barber. Everything is public, except the barbers that an admin hides.
create table public.barbers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (trim(name) <> '' and length(name) <= 60),
  specialty text check (trim(specialty) <> '' and length(specialty) <= 80),
  -- The year when they started, so the years of experience are never old.
  since_year integer check (since_year between 1950 and 2100),
  bio text check (trim(bio) <> '' and length(bio) <= 600),
  -- Without the @.
  instagram text check (instagram ~ '^[a-z0-9._]{1,30}$'),
  -- The file. Another photo has another id, so no browser shows the old one.
  photo_id uuid unique,
  visible boolean not null default true,
  -- Deferrable, so one update can swap two of them.
  position integer not null unique deferrable,
  created_at timestamptz not null default now()
);

alter table public.barbers enable row level security;
revoke all on public.barbers from anon, authenticated;
grant select on public.barbers to anon, authenticated;
grant update (visible), delete on public.barbers to authenticated;
grant all on public.barbers to service_role;

create policy "Everyone reads the visible barbers" on public.barbers for select using (visible);
create policy "Admins read every barber" on public.barbers for select to authenticated
  using ((select private.is_admin()));
create policy "Admins show and hide barbers" on public.barbers for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins delete barbers" on public.barbers for delete to authenticated
  using ((select private.is_admin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('barbers', 'barbers', true, 307200, array['image/jpeg']);

create policy "Admins upload the photos of barbers" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'barbers'
    and name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.jpg$'
    and (select private.is_admin())
  );
-- Supabase has to find a file to delete it.
create policy "Admins find the photos of barbers" on storage.objects for select to authenticated
  using (bucket_id = 'barbers' and (select private.is_admin()));
create policy "Admins delete the photos of barbers" on storage.objects for delete to authenticated
  using (bucket_id = 'barbers' and (select private.is_admin()));

-- Changes a barber, or adds one at the end when there is no id. The photo only changes when
-- `p_change_photo` says so, and its file has to be there. Without `p_photo_id`, it is removed. Returns
-- the photo that nobody uses now, so its file can be deleted.
create function public.save_barber(
  p_id uuid, p_name text, p_specialty text, p_since_year integer, p_bio text, p_instagram text,
  p_change_photo boolean, p_photo_id uuid
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_photo uuid;
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- Two admins at the same time could go over the limit, or get the same position.
  lock table public.barbers in share row exclusive mode;
  if p_change_photo and p_photo_id is not null and not exists (
    select 1 from storage.objects where bucket_id = 'barbers' and name = p_photo_id || '.jpg'
  ) then
    raise exception 'photo_missing';
  end if;
  if p_id is null then
    -- The page has the same number, in MAX_BARBERS.
    if (select count(*) from public.barbers) >= 12 then
      raise exception 'too_many_barbers';
    end if;
    insert into public.barbers
      (name, specialty, since_year, bio, instagram, photo_id, position)
    select p_name, p_specialty, p_since_year, p_bio, p_instagram,
      case when p_change_photo then p_photo_id end, coalesce(max(position), 0) + 1
    from public.barbers;
    return null;
  end if;
  select photo_id into v_photo from public.barbers where id = p_id;
  if not found then
    raise exception 'barber_not_found';
  end if;
  update public.barbers
  set name = p_name, specialty = p_specialty, since_year = p_since_year, bio = p_bio,
    instagram = p_instagram, photo_id = case when p_change_photo then p_photo_id else photo_id end
  where id = p_id;
  return case when p_change_photo then nullif(v_photo, p_photo_id) end;
end;
$$;
revoke execute on function
  public.save_barber(uuid, text, text, integer, text, text, boolean, uuid)
  from public, anon, authenticated;
grant execute on function
  public.save_barber(uuid, text, text, integer, text, text, boolean, uuid) to authenticated;

-- Swaps a barber with the one before, or after. The first and the last one stay in their place.
create function public.move_barber(p_id uuid, p_earlier boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_position integer;
  v_other integer;
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  lock table public.barbers in share row exclusive mode;
  select position into v_position from public.barbers where id = p_id;
  if not found then
    raise exception 'barber_not_found';
  end if;
  if p_earlier then
    select max(position) into v_other from public.barbers where position < v_position;
  else
    select min(position) into v_other from public.barbers where position > v_position;
  end if;
  if v_other is not null then
    update public.barbers
    set position = case position when v_position then v_other else v_position end
    where position in (v_position, v_other);
  end if;
end;
$$;
revoke execute on function public.move_barber(uuid, boolean) from public, anon, authenticated;
grant execute on function public.move_barber(uuid, boolean) to authenticated;
