-- What the admins change in the services, the benefits, the missions, and the accounts. Like in
-- `settings_changes`, nobody can write, change, or delete this history from the site.
create table public.admin_changes (
  id uuid primary key default gen_random_uuid(),
  changed_at timestamptz not null default now(),
  -- Null when the change was made in Supabase, or when that account no longer exists.
  changed_by uuid references public.profiles (id) on delete set null,
  item text not null check (item in ('service', 'reward', 'mission', 'account')),
  action text not null check (action in ('added', 'changed', 'deleted')),
  -- The name that it had then, or the points of a reward. Never the one of a person.
  item_name text,
  -- The birth dates are personal data, so they are deleted with the account.
  account_id uuid references public.profiles (id) on delete cascade,
  -- The column, only when it is a change. The values can be null, like the goal of a mission.
  field text,
  old_value text,
  new_value text,
  check ((action = 'changed') = (field is not null)),
  check (item <> 'account' or item_name is null)
);
create index on public.admin_changes (changed_at);
create index on public.admin_changes (account_id);

alter table public.admin_changes enable row level security;
revoke all on public.admin_changes from anon, authenticated, service_role;
grant select on public.admin_changes to authenticated, service_role;

create policy "Admins read the changes" on public.admin_changes for select to authenticated
  using ((select private.is_admin()));

-- The arguments are the kind of item and then the columns to save.
create function private.save_admin_changes() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_item text := tg_argv[0];
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_row jsonb := coalesce(v_old, v_new);
  -- Whoever deletes their own account is no longer there.
  v_admin uuid := case when tg_op = 'DELETE' then nullif(auth.uid(), (v_row ->> 'id')::uuid)
    else auth.uid() end;
  v_name text := case v_item
    when 'reward' then v_row ->> 'points' when 'account' then null else v_row ->> 'name' end;
begin
  if tg_op = 'UPDATE' then
    insert into public.admin_changes
      (changed_by, item, action, item_name, account_id, field, old_value, new_value)
    select v_admin, v_item, 'changed', v_name,
      case when v_item = 'account' then (v_row ->> 'id')::uuid end,
      field, v_old ->> field, v_new ->> field
    from unnest(tg_argv[1:]) field
    where v_old ->> field is distinct from v_new ->> field;
  else
    insert into public.admin_changes (changed_by, item, action, item_name)
    values (v_admin, v_item, case tg_op when 'INSERT' then 'added' else 'deleted' end, v_name);
  end if;
  return null;
end;
$$;
revoke execute on function private.save_admin_changes() from public, anon, authenticated;

create trigger save_admin_changes after insert or update or delete on public.services
for each row execute function
  private.save_admin_changes('service', 'name', 'price_cents', 'points', 'active');
create trigger save_admin_changes after insert or update or delete on public.rewards
for each row execute function private.save_admin_changes('reward', 'points', 'discount_percent');
create trigger save_admin_changes after insert or update or delete on public.missions
for each row execute function
  private.save_admin_changes('mission', 'name', 'goal', 'points', 'period', 'active');
-- The customers change their own name and phone, so those are not here.
create trigger save_admin_changes after update of birth_date, active or delete on public.profiles
for each row execute function private.save_admin_changes('account', 'birth_date', 'active');
