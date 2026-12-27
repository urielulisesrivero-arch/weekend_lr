-- The email of a profile was only written at sign-up. If the account changes its email, through the
-- API or in the Supabase dashboard, the emails and the panel must use the new one.
create function private.copy_email_to_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;
revoke execute on function private.copy_email_to_profile() from public, anon;

create trigger copy_email_to_profile after update of email on auth.users
for each row when (old.email is distinct from new.email)
execute function private.copy_email_to_profile();

update public.profiles as p set email = u.email
from auth.users as u
where u.id = p.id and u.email <> p.email;
