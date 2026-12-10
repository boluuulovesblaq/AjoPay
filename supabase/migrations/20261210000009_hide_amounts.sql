-- AjoPay: "Hide amounts" enforced on the server (10 Dec 2026).
--
-- A per-user setting saved on the profile (so it follows the person to every device). While it is on,
-- get_my_dashboard and get_group_overview send null for every *_kobo field, so amounts are not in the API
-- response at all, and the response carries amounts_hidden: true.
-- Kept, because the person is acting and needs the real figure:
--   dashboard: to_pay (what to transfer), to_confirm (match against the bank statement), open_disputes;
--   overview:  activity items waiting for this person to confirm;
--   get_payment_details (the pay screen) is not changed.
-- This is privacy from onlookers, not access control: who may see what is still decided by group visibility.

alter table public.profiles add column hide_amounts boolean not null default false;

create function public.set_hide_amounts(p_hidden boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'not_authenticated'; end if;
  if p_hidden is null then raise exception 'invalid_input'; end if;
  update profiles set hide_amounts = p_hidden where id = u;
  return p_hidden;
end $$;

-- Every key ending in _kobo, at any depth, set to null.
create function public._mask_kobo(j jsonb) returns jsonb
language plpgsql immutable as $$
declare k text; v jsonb; r jsonb;
begin
  if j is null then return null; end if;
  case jsonb_typeof(j)
    when 'object' then
      r := '{}'::jsonb;
      for k, v in select * from jsonb_each(j) loop
        r := r || jsonb_build_object(k, case when k like '%\_kobo' then 'null'::jsonb else public._mask_kobo(v) end);
      end loop;
      return r;
    when 'array' then
      return coalesce((select jsonb_agg(public._mask_kobo(e) order by n) from jsonb_array_elements(j) with ordinality x(e, n)), '[]'::jsonb);
    else
      return j;
  end case;
end $$;

create function public._amounts_hidden() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select hide_amounts from profiles where id = auth.uid()), false)
$$;

-- The existing functions keep their logic under a private name; the public names wrap them.
alter function public.get_my_dashboard() rename to _get_my_dashboard_full;
alter function public.get_group_overview(uuid) rename to _get_group_overview_full;

create function public.get_my_dashboard() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_full jsonb := public._get_my_dashboard_full();
begin
  if not public._amounts_hidden() then return v_full || '{"amounts_hidden": false}'; end if;
  return public._mask_kobo(v_full) || jsonb_build_object(
    'to_pay', v_full -> 'to_pay',
    'to_confirm', v_full -> 'to_confirm',
    'open_disputes', v_full -> 'open_disputes',
    'amounts_hidden', true);
end $$;

create function public.get_group_overview(p_group_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_full jsonb := public._get_group_overview_full(p_group_id);
  mine uuid[];
begin
  if v_full is null or not public._amounts_hidden() then return v_full || '{"amounts_hidden": false}'; end if;
  -- payments waiting for me to confirm keep their amount
  select coalesce(array_agg(t.id), '{}') into mine
  from transactions t join group_members rm on rm.id = t.recipient_member_id
  where t.group_id = p_group_id and t.status = 'claimed' and rm.user_id = auth.uid();

  return public._mask_kobo(v_full) || jsonb_build_object(
    'activity', coalesce((
      select jsonb_agg(case when (a ->> 'transaction_id')::uuid = any (mine) then a else public._mask_kobo(a) end order by n)
      from jsonb_array_elements(v_full -> 'activity') with ordinality x(a, n)), '[]'::jsonb),
    'amounts_hidden', true);
end $$;

-- Privileges: the wrappers are the only way in.
revoke execute on function public._get_my_dashboard_full() from public, anon, authenticated;
revoke execute on function public._get_group_overview_full(uuid) from public, anon, authenticated;
revoke execute on function public._mask_kobo(jsonb) from public, anon, authenticated;
revoke execute on function public._amounts_hidden() from public, anon, authenticated;
revoke execute on function public.get_my_dashboard() from public, anon;
revoke execute on function public.get_group_overview(uuid) from public, anon;
revoke execute on function public.set_hide_amounts(boolean) from public, anon;
grant execute on function public.get_my_dashboard() to authenticated;
grant execute on function public.get_group_overview(uuid) to authenticated;
grant execute on function public.set_hide_amounts(boolean) to authenticated;
