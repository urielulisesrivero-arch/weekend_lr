-- The payment and contact details of the shop. Admins load the real values from the panel.
create table public.shop_settings (
  id boolean primary key default true check (id), -- Only one row can exist.
  transfer_alias text not null default '' check (transfer_alias ~ '^([A-Za-z0-9.-]{6,20})?$'),
  cvu text not null default '' check (cvu ~ '^([0-9]{22})?$'),
  account_holder text not null default '' check (length(account_holder) <= 120),
  mercado_pago_url text not null default ''
    check (mercado_pago_url ~ '^(https://\S+)?$' and length(mercado_pago_url) <= 300),
  whatsapp text not null default '' check (whatsapp ~ '^(\+[1-9][0-9]{7,14})?$')
);
insert into public.shop_settings default values;

alter table public.shop_settings enable row level security;
revoke all on public.shop_settings from anon, authenticated;
-- Visitors only get the WhatsApp number. The payment details need an account.
grant select (whatsapp) on public.shop_settings to anon;
grant select on public.shop_settings to authenticated;
grant update (transfer_alias, cvu, account_holder, mercado_pago_url, whatsapp)
  on public.shop_settings to authenticated;
grant all on public.shop_settings to service_role;

create policy "Everyone reads the settings" on public.shop_settings for select using (true);
create policy "Admins edit the settings" on public.shop_settings for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
