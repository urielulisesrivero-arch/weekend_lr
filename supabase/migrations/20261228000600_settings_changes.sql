-- Every change of the payment and contact details. Whoever changes the alias receives the transfers
-- of the customers, so nobody can write, change, or delete this history from the site.
create table public.settings_changes (
  id uuid primary key default gen_random_uuid(),
  changed_at timestamptz not null default now(),
  -- Null when the change was made in Supabase, or when that account no longer exists.
  changed_by uuid references public.profiles (id) on delete set null,
  field text not null, -- The column of `shop_settings`.
  old_value text not null,
  new_value text not null
);
create index on public.settings_changes (changed_at);

alter table public.settings_changes enable row level security;
revoke all on public.settings_changes from anon, authenticated, service_role;
grant select on public.settings_changes to authenticated, service_role;

create policy "Admins read the changes" on public.settings_changes for select to authenticated
  using ((select private.is_admin()));

create function private.save_settings_changes() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.settings_changes (changed_by, field, old_value, new_value)
  select auth.uid(), key, o.value, n.value
  from jsonb_each_text(to_jsonb(old)) o join jsonb_each_text(to_jsonb(new)) n using (key)
  where o.value <> n.value;
  return null;
end;
$$;
revoke execute on function private.save_settings_changes() from public, anon, authenticated;

create trigger save_settings_changes after update on public.shop_settings
for each row execute function private.save_settings_changes();
