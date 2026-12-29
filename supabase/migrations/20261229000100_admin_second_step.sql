-- Being an admin also takes the second step to sign in, the code of an authenticator app. Supabase
-- marks those sessions with the level aal2. Without it, an admin has the permissions of a customer.
create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' and exists (
    select 1 from public.profiles where id = auth.uid() and active and role = 'admin'
  );
$$;

create or replace function public.set_booking_alerts(p_enabled boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.profiles set booking_alerts = p_enabled where id = auth.uid();
end;
$$;
