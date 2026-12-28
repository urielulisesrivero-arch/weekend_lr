-- Each admin chooses whether to get an email when a customer books.
alter table public.profiles add column booking_alerts boolean not null default false;

create function public.set_booking_alerts(p_enabled boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles set booking_alerts = p_enabled
  where id = auth.uid() and active and role = 'admin';
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.set_booking_alerts(boolean) from public, anon;
grant execute on function public.set_booking_alerts(boolean) to authenticated;
