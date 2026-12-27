-- New codes leave out the characters that are mistaken for others when someone reads them out loud
-- or copies them by hand. The codes from before still work, so the check of the table stays the same.
-- Only the alphabet changes in this function.
create or replace function public.redeem_reward(
  p_reward_id uuid, p_points integer, p_discount_percent integer
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  -- Without O and 0, I, L and 1, B, V and 8, S and 5, and Z and 2.
  c_alphabet constant text := 'ACDEFGHJKMNPQRTUWXY34679';
  v_constraint text;
  v_code text;
  v_id uuid;
begin
  -- The lock stops two requests from spending the same points.
  perform 1 from public.profiles where id = auth.uid() and active for update;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform 1 from public.rewards
  where id = p_reward_id and points = p_points and discount_percent = p_discount_percent;
  if not found then
    raise exception 'reward_changed';
  end if;
  if p_points > (
    select coalesce(sum(points), 0) from public.point_movements where customer_id = auth.uid()
  ) then
    raise exception 'not_enough_points';
  end if;

  loop
    -- Random UUIDs come from a secure source, so codes cannot be predicted.
    select string_agg(
      substr(
        c_alphabet,
        1 + ('x' || substr(md5(gen_random_uuid()::text), 1, 7))::bit(28)::int % length(c_alphabet),
        1
      ),
      ''
    ) into v_code from generate_series(1, 5);
    begin
      insert into public.redemptions (customer_id, code, points, discount_percent)
      values (auth.uid(), v_code, p_points, p_discount_percent) returning id into v_id;
      exit;
    exception when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint <> 'redemptions_code_key' then
        raise;
      end if;
    end;
  end loop;

  insert into public.point_movements (customer_id, kind, points, redemption_id)
  values (auth.uid(), 'redeemed', -p_points, v_id);
  return v_code;
end;
$$;
