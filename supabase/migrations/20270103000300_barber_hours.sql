-- The days and hours when each barber is at the shop, as the admin writes them. It is only for reading:
-- customers still book a day, not a barber.
alter table public.barbers
  add column hours text check (trim(hours) <> '' and length(hours) <= 120);

drop function public.save_barber(uuid, text, text, integer, text, text, boolean, uuid);
-- Changes a barber, or adds one at the end when there is no id. The photo only changes when
-- `p_change_photo` says so, and its file has to be there. Without `p_photo_id`, it is removed. Returns
-- the photo that nobody uses now, so its file can be deleted. `p_hours` is the last one and can be
-- missing, so the page that was published before this migration still works.
create function public.save_barber(
  p_id uuid, p_name text, p_specialty text, p_since_year integer, p_bio text, p_instagram text,
  p_change_photo boolean, p_photo_id uuid, p_hours text default null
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
      (name, specialty, hours, since_year, bio, instagram, photo_id, position)
    select p_name, p_specialty, p_hours, p_since_year, p_bio, p_instagram,
      case when p_change_photo then p_photo_id end, coalesce(max(position), 0) + 1
    from public.barbers;
    return null;
  end if;
  select photo_id into v_photo from public.barbers where id = p_id;
  if not found then
    raise exception 'barber_not_found';
  end if;
  update public.barbers
  set name = p_name, specialty = p_specialty, hours = p_hours, since_year = p_since_year,
    bio = p_bio, instagram = p_instagram,
    photo_id = case when p_change_photo then p_photo_id else photo_id end
  where id = p_id;
  return case when p_change_photo then nullif(v_photo, p_photo_id) end;
end;
$$;
revoke execute on function
  public.save_barber(uuid, text, text, integer, text, text, boolean, uuid, text)
  from public, anon, authenticated;
grant execute on function
  public.save_barber(uuid, text, text, integer, text, text, boolean, uuid, text) to authenticated;
