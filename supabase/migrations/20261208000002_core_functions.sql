-- AjoPay: helpers, signup, groups, membership and invite links.
-- Every function the app calls is SECURITY DEFINER and checks the caller itself;
-- the client never writes to a table directly (see the security migration).
-- Errors are raised with short snake_case messages the frontend can map to copy.

-- ---------------------------------------------------------------------------
-- Small helpers
-- ---------------------------------------------------------------------------

-- Today in Lagos, not UTC.
create function public._today() returns date
language sql stable as $$ select (now() at time zone 'Africa/Lagos')::date $$;

-- The signed-in user, or an error.
create function public._uid() returns uuid
language plpgsql stable as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'not_authenticated'; end if;
  return u;
end $$;

-- Random code from an alphabet with no lookalikes (no 0/O, 1/I/L). Uses gen_random_uuid's
-- strong randomness, skipping the fixed version/variant bytes.
create function public._random_code(len int) returns text
language plpgsql volatile as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  b bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  usable int[] := array[0, 1, 2, 3, 4, 5, 7, 9, 10, 11, 12, 13, 14, 15];
  result text := '';
begin
  if len > 14 then raise exception 'code too long'; end if;
  for i in 1..len loop
    result := result || substr(alphabet, (get_byte(b, usable[i]) % 31) + 1, 1);
  end loop;
  return result;
end $$;

-- Narration / receipt codes, unique across every place they are used.
create function public._new_ref(prefix text, len int default 6) returns text
language plpgsql volatile as $$
declare c text;
begin
  loop
    c := prefix || '-' || public._random_code(len);
    exit when not exists (select 1 from public.obligations where reference_code = c)
          and not exists (select 1 from public.group_members where pay_reference = c)
          and not exists (select 1 from public.transactions where reference_code = c);
  end loop;
  return c;
end $$;

create function public._new_invite_code() returns text
language plpgsql volatile as $$
declare c text;
begin
  loop
    c := public._random_code(8);
    exit when not exists (select 1 from public.invite_codes where code = c);
  end loop;
  return c;
end $$;

-- 128-bit secret for guest receipt links.
create function public._new_token() returns text
language sql volatile as $$
  select replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
$$;

-- Nigerian phone numbers to +234XXXXXXXXXX.
create function public._normalize_phone(p text) returns text
language plpgsql immutable as $$
declare d text := regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g');
begin
  if d = '' then return null; end if;
  if length(d) = 11 and left(d, 1) = '0' then return '+234' || substr(d, 2); end if;
  if length(d) = 13 and left(d, 3) = '234' then return '+' || d; end if;
  if length(d) = 10 and left(d, 1) in ('7', '8', '9') then return '+234' || d; end if;
  raise exception 'invalid_phone';
end $$;

create function public._try_uuid(t text) returns uuid
language plpgsql immutable as $$
begin
  return t::uuid;
exception when others then
  return null;
end $$;

create function public._normalize_code(p text) returns text
language sql immutable as $$ select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')) $$;

create function public._step(f public.frequency) returns interval
language sql immutable as $$
  select case f
    when 'daily' then interval '1 day'
    when 'weekly' then interval '7 days'
    when 'biweekly' then interval '14 days'
    when 'monthly' then interval '1 month'
    else null end
$$;

create function public._visibility_rank(v public.visibility_level) returns int
language sql immutable as $$
  select case v when 'count' then 1 when 'names' then 2 when 'names_status' then 3 when 'full' then 4 end
$$;

-- Largest single amount accepted anywhere: ₦100,000,000.
create function public._max_amount() returns bigint
language sql immutable as $$ select 10000000000::bigint $$;

create function public._last4(account_number text) returns text
language sql immutable as $$ select '****' || right(account_number, 4) $$;

-- ---------------------------------------------------------------------------
-- Membership checks (also used by row-level security policies)
-- ---------------------------------------------------------------------------

create function public.is_group_member(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from group_members
    where group_id = gid and user_id = auth.uid() and status = 'active')
$$;

-- Active or pending: can see the group's basic details.
create function public.is_group_participant(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from group_members
    where group_id = gid and user_id = auth.uid() and status in ('active', 'pending'))
$$;

create function public.is_group_organizer(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from group_members
    where group_id = gid and user_id = auth.uid() and status = 'active' and is_organizer)
$$;

-- Organizer or holder: sees everything in the group.
create function public.can_manage_group(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from group_members m join groups g on g.id = m.group_id
    where m.group_id = gid and m.user_id = auth.uid() and m.status = 'active'
      and (m.is_organizer or g.holder_member_id = m.id))
$$;

create function public.is_my_member(mid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where id = mid and user_id = auth.uid())
$$;

create function public.my_contributor_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from contributors where user_id = auth.uid()
$$;

-- ---------------------------------------------------------------------------
-- Internal writers
-- ---------------------------------------------------------------------------

create function public._notify(p_user uuid, p_type text, p_payload jsonb) returns void
language sql security definer set search_path = public as $$
  insert into notifications (user_id, type, payload) values (p_user, p_type, coalesce(p_payload, '{}'::jsonb))
$$;

-- Notify every active member of a group, optionally skipping one user.
create function public._notify_group(p_group uuid, p_type text, p_payload jsonb, p_except uuid default null) returns void
language sql security definer set search_path = public as $$
  insert into notifications (user_id, type, payload)
  select m.user_id, p_type, coalesce(p_payload, '{}'::jsonb) || jsonb_build_object('group_id', p_group)
  from group_members m
  where m.group_id = p_group and m.status = 'active' and m.user_id is distinct from p_except
$$;

-- Notify the people who manage a group (organizer and holder).
create function public._notify_managers(p_group uuid, p_type text, p_payload jsonb, p_except uuid default null) returns void
language sql security definer set search_path = public as $$
  insert into notifications (user_id, type, payload)
  select distinct m.user_id, p_type, coalesce(p_payload, '{}'::jsonb) || jsonb_build_object('group_id', p_group)
  from group_members m join groups g on g.id = m.group_id
  where m.group_id = p_group and m.status = 'active'
    and (m.is_organizer or g.holder_member_id = m.id)
    and m.user_id is distinct from p_except
$$;

create function public._log(p_group uuid, p_action text, p_old jsonb, p_new jsonb) returns void
language sql security definer set search_path = public as $$
  insert into audit_log (group_id, actor_id, action, old_value, new_value)
  values (p_group, auth.uid(), p_action, p_old, p_new)
$$;

-- Ledger account id for a group, creating a member's balance account on first use.
create function public._account(p_group uuid, p_kind public.ledger_account_kind, p_member uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  select id into a from ledger_accounts
  where group_id = p_group and kind = p_kind and member_id is not distinct from p_member;
  if a is null then
    insert into ledger_accounts (group_id, kind, member_id) values (p_group, p_kind, p_member)
    returning id into a;
  end if;
  return a;
end $$;

-- Adds (or re-activates) a membership with its narration code and balance account.
create function public._add_member(
  p_group uuid, p_user uuid, p_status public.member_status,
  p_is_organizer boolean default false, p_contributes boolean default true, p_bank uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare mid uuid;
begin
  insert into group_members (group_id, user_id, is_organizer, contributes, status, bank_account_id, pay_reference)
  values (p_group, p_user, p_is_organizer, p_contributes, p_status, p_bank, public._new_ref('AJ'))
  on conflict (group_id, user_id) do update
    set status = excluded.status,
        bank_account_id = coalesce(excluded.bank_account_id, group_members.bank_account_id)
  returning id into mid;
  perform public._account(p_group, 'member_balance', mid);
  return mid;
end $$;

create function public._issue_invite_code(
  p_group uuid, p_type public.invite_link_type, p_rotation interval, p_max_uses int
) returns public.invite_codes
language plpgsql security definer set search_path = public as $$
declare r invite_codes;
begin
  if p_rotation is not null and p_rotation < interval '15 minutes' then
    raise exception 'rotation_too_short';
  end if;
  insert into invite_codes (group_id, code, link_type, rotation_interval, expires_at, max_uses, created_by)
  values (p_group, public._new_invite_code(), p_type, p_rotation,
          case when p_rotation is null then null else now() + p_rotation end,
          p_max_uses, auth.uid())
  returning * into r;
  return r;
end $$;

-- Bank account the caller owns and has not deactivated.
create function public._my_active_bank(p_bank uuid) returns public.bank_accounts
language plpgsql stable security definer set search_path = public as $$
declare b bank_accounts;
begin
  select * into b from bank_accounts
  where id = p_bank and user_id = auth.uid() and deactivated_at is null;
  if not found then raise exception 'bank_account_not_found'; end if;
  return b;
end $$;

-- ---------------------------------------------------------------------------
-- Signup: profile + contributor row for every new auth user
-- ---------------------------------------------------------------------------
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_name text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1), 'AjoPay user');
  v_phone text;
begin
  begin
    v_phone := public._normalize_phone(coalesce(new.phone, new.raw_user_meta_data ->> 'phone'));
  exception when others then
    v_phone := null;
  end;
  if v_phone is not null and exists (select 1 from profiles where phone = v_phone) then
    v_phone := null;
  end if;
  if length(v_name) < 2 then v_name := 'AjoPay user'; end if;

  insert into profiles (id, full_name, email, phone) values (new.id, left(v_name, 120), new.email, v_phone);

  -- Adopt guest history only for a phone the auth system has verified.
  if new.phone_confirmed_at is not null and v_phone is not null
     and exists (select 1 from contributors where phone = v_phone and user_id is null) then
    update contributors set user_id = new.id, name = left(v_name, 120)
    where phone = v_phone and user_id is null;
  else
    insert into contributors (user_id, name, phone)
    values (new.id, left(v_name, 120),
            case when new.phone_confirmed_at is not null
                  and not exists (select 1 from contributors where phone = v_phone) then v_phone end);
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Profile and bank accounts
-- ---------------------------------------------------------------------------
create function public.update_my_profile(p_full_name text default null, p_phone text default null)
returns public.profiles
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  v_phone text := public._normalize_phone(p_phone);
  r profiles;
begin
  if v_phone is not null and exists (select 1 from profiles where phone = v_phone and id <> u) then
    raise exception 'phone_in_use';
  end if;
  update profiles
     set full_name = coalesce(nullif(trim(p_full_name), ''), full_name),
         phone = coalesce(v_phone, phone)
   where id = u
  returning * into r;
  update contributors set name = r.full_name where user_id = u;
  return r;
end $$;

-- Once phone sign-in exists: merge the guest history recorded under a verified phone.
create function public.link_verified_phone() returns int
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  v_phone text;
  v_guest uuid;
  v_mine uuid := public.my_contributor_id();
  moved int;
begin
  select public._normalize_phone(phone) into v_phone
  from auth.users where id = u and phone_confirmed_at is not null;
  if v_phone is null then raise exception 'phone_not_verified'; end if;

  select id into v_guest from contributors where phone = v_phone and user_id is null;
  if v_guest is null then return 0; end if;

  perform set_config('ajopay.allow_contributor_merge', 'on', true);
  update transactions set payer_contributor_id = v_mine where payer_contributor_id = v_guest;
  get diagnostics moved = row_count;
  perform set_config('ajopay.allow_contributor_merge', 'off', true);

  delete from contributors where id = v_guest;
  update contributors set phone = v_phone where id = v_mine and phone is null;
  return moved;
end $$;

create function public.add_bank_account(
  p_bank_code text, p_bank_name text, p_account_number text, p_account_name text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  b uuid;
begin
  if (select count(*) from bank_accounts where user_id = u and deactivated_at is null) >= 5 then
    raise exception 'too_many_bank_accounts';
  end if;
  insert into bank_accounts (user_id, bank_code, bank_name, account_number, account_name)
  values (u, trim(p_bank_code), trim(p_bank_name), regexp_replace(p_account_number, '\s', '', 'g'), trim(p_account_name))
  returning id into b;
  return b;
end $$;

create function public.deactivate_bank_account(p_bank_account_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid := public._uid();
begin
  perform public._my_active_bank(p_bank_account_id);
  if exists (select 1 from groups g where g.holder_bank_account_id = p_bank_account_id and g.status in ('draft', 'active'))
     or exists (select 1 from group_members m join groups g on g.id = m.group_id
                where m.bank_account_id = p_bank_account_id and m.status = 'active' and g.status in ('draft', 'active')) then
    raise exception 'bank_account_in_use';
  end if;
  update bank_accounts set deactivated_at = now() where id = p_bank_account_id and user_id = u;
end $$;

-- Sets where the caller receives money in a group. If members pay into this account
-- (the holder, or anyone in a peer-to-peer circle) every member is alerted.
create function public.set_receiving_account(p_group_id uuid, p_bank_account_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  m group_members;
  g groups;
  b_new bank_accounts := public._my_active_bank(p_bank_account_id);
  b_old bank_accounts;
  is_holder boolean;
begin
  select * into m from group_members where group_id = p_group_id and user_id = u and status = 'active';
  if not found then raise exception 'not_a_member'; end if;
  select * into g from groups where id = p_group_id;
  is_holder := g.holder_member_id = m.id;

  if m.bank_account_id = p_bank_account_id then return; end if;
  select * into b_old from bank_accounts where id = m.bank_account_id;

  update group_members
     set bank_account_id = p_bank_account_id,
         bank_changed_at = case when m.bank_account_id is null then bank_changed_at else now() end
   where id = m.id;

  if is_holder then
    update groups set holder_bank_account_id = p_bank_account_id, holder_bank_changed_at = now()
    where id = g.id;
  end if;

  if m.bank_account_id is not null and (is_holder or g.receiver_mode = 'direct') then
    perform public._log(g.id, 'receiving_account.changed',
      jsonb_build_object('bank', b_old.bank_name, 'account', public._last4(b_old.account_number)),
      jsonb_build_object('bank', b_new.bank_name, 'account', public._last4(b_new.account_number),
                         'member_id', m.id, 'is_holder', is_holder));
    perform public._notify_group(g.id, 'bank.changed',
      jsonb_build_object('member_id', m.id, 'is_holder', is_holder,
                         'bank', b_new.bank_name, 'account', public._last4(b_new.account_number)), u);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Groups
-- ---------------------------------------------------------------------------
create function public.create_group(
  p_name text,
  p_template public.group_template,
  p_amount_mode public.amount_mode,
  p_frequency public.frequency,
  p_amount_kobo bigint default null,
  p_description text default null,
  p_receiver_mode public.receiver_mode default null,
  p_payout_mode public.payout_mode default null,
  p_visibility public.visibility_level default null,
  p_payout_order public.payout_order default null,
  p_total_cycles int default null,
  p_target_kobo bigint default null,
  p_start_date date default null,
  p_end_date date default null,
  p_require_join_approval boolean default false,
  p_bank_account_id uuid default null,
  p_organizer_contributes boolean default true,
  p_join_rotation interval default null,
  p_join_max_uses int default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  v_rm receiver_mode;
  v_pm payout_mode;
  v_vis visibility_level;
  v_group uuid;
  v_member uuid;
  v_status group_status;
begin
  -- template presets, each overridable
  v_rm := coalesce(p_receiver_mode, case p_template when 'ajo_p2p' then 'direct' else 'holder' end::receiver_mode);
  v_pm := coalesce(p_payout_mode, case p_template
            when 'ajo_p2p' then 'rotating' when 'managed_ajo' then 'rotating'
            when 'group_savings' then 'individual' else 'project' end::payout_mode);
  v_vis := coalesce(p_visibility, case p_template
            when 'ajo_p2p' then 'names_status' when 'managed_ajo' then 'names_status'
            when 'group_savings' then 'names' else 'full' end::visibility_level);

  if v_pm = 'rotating' and p_frequency = 'once' then
    raise exception 'rotating_needs_a_schedule';
  end if;
  if p_amount_kobo is not null and p_amount_kobo > public._max_amount() then
    raise exception 'amount_too_large';
  end if;
  if (v_rm = 'holder' or p_organizer_contributes) and p_bank_account_id is null then
    raise exception 'bank_account_required';
  end if;
  if p_bank_account_id is not null then
    perform public._my_active_bank(p_bank_account_id);
  end if;

  -- groups with no schedule are open for payments straight away
  v_status := case when p_frequency = 'once' or p_amount_mode = 'open' then 'active' else 'draft' end;

  insert into groups (name, description, template, receiver_mode, payout_mode, payout_order, visibility,
                      amount_mode, amount_kobo, frequency, total_cycles, target_kobo, start_date, end_date,
                      require_join_approval, status, created_by)
  values (trim(p_name), p_description, p_template, v_rm, v_pm,
          case when v_pm = 'rotating' then coalesce(p_payout_order, 'first_come') end,
          v_vis, p_amount_mode, p_amount_kobo, p_frequency, p_total_cycles, p_target_kobo,
          case when v_status = 'active' then coalesce(p_start_date, public._today()) else p_start_date end,
          p_end_date, p_require_join_approval, v_status, u)
  returning id into v_group;

  v_member := public._add_member(v_group, u, 'active', true, p_organizer_contributes, p_bank_account_id);

  if v_rm = 'holder' then
    update groups set holder_member_id = v_member, holder_bank_account_id = p_bank_account_id
    where id = v_group;
  end if;

  perform public._account(v_group, 'external');
  perform public._account(v_group, 'pool');
  perform public._account(v_group, 'expenses');

  perform public._issue_invite_code(v_group, 'join', p_join_rotation, p_join_max_uses);
  if v_rm = 'holder' then
    perform public._issue_invite_code(v_group, 'contribute', null, null);
  end if;

  perform public._log(v_group, 'group.created', null,
    jsonb_build_object('template', p_template, 'receiver_mode', v_rm, 'payout_mode', v_pm, 'visibility', v_vis));
  return v_group;
end $$;

create function public.update_group_details(
  p_group_id uuid,
  p_name text default null,
  p_description text default null,
  p_require_join_approval boolean default null,
  p_target_kobo bigint default null,
  p_end_date date default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._uid();
  if not public.is_group_organizer(p_group_id) then raise exception 'not_the_organizer'; end if;
  update groups set
    name = coalesce(nullif(trim(p_name), ''), name),
    description = coalesce(p_description, description),
    require_join_approval = coalesce(p_require_join_approval, require_join_approval),
    target_kobo = coalesce(p_target_kobo, target_kobo),
    end_date = coalesce(p_end_date, end_date)
  where id = p_group_id;
end $$;

-- Tightening is always allowed; loosening tells every member and is logged.
create function public.update_group_visibility(p_group_id uuid, p_visibility public.visibility_level) returns void
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  v_old visibility_level;
begin
  if not public.is_group_organizer(p_group_id) then raise exception 'not_the_organizer'; end if;
  select visibility into v_old from groups where id = p_group_id for update;
  if v_old = p_visibility then return; end if;

  update groups set visibility = p_visibility where id = p_group_id;
  perform public._log(p_group_id, 'visibility.changed', to_jsonb(v_old), to_jsonb(p_visibility));

  if public._visibility_rank(p_visibility) > public._visibility_rank(v_old) then
    perform public._notify_group(p_group_id, 'visibility.loosened',
      jsonb_build_object('from', v_old, 'to', p_visibility), u);
  end if;
end $$;

create function public.cancel_group(p_group_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid := public._uid();
begin
  if not public.is_group_organizer(p_group_id) then raise exception 'not_the_organizer'; end if;
  update groups set status = 'cancelled' where id = p_group_id and status in ('draft', 'active');
  if not found then raise exception 'group_not_open'; end if;
  update invite_codes set revoked_at = now(), revoke_reason = 'regenerated'
  where group_id = p_group_id and revoked_at is null;
  perform public._log(p_group_id, 'group.cancelled', null, jsonb_build_object('reason', p_reason));
  perform public._notify_group(p_group_id, 'group.cancelled', jsonb_build_object('reason', p_reason), u);
end $$;

-- ---------------------------------------------------------------------------
-- Schedule
-- ---------------------------------------------------------------------------

-- Obligations for one member on the remaining cycles of a scheduled, non-rotating group.
create function public._generate_member_obligations(p_member uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m group_members;
  g groups;
begin
  select * into m from group_members where id = p_member;
  select * into g from groups where id = m.group_id;
  if g.status <> 'active' or g.payout_mode = 'rotating' or not m.contributes
     or g.amount_mode = 'open' or g.frequency = 'once' then
    return;
  end if;
  insert into obligations (group_id, cycle_id, member_id, amount_kobo, reference_code)
  select g.id, c.id, m.id, g.amount_kobo, public._new_ref('AJ')
  from cycles c
  where c.group_id = g.id and c.due_date >= public._today()
    and not exists (select 1 from obligations o where o.cycle_id = c.id and o.member_id = m.id);
end $$;

-- Manual payout order for a rotating circle, before it starts.
create function public.set_payout_positions(p_group_id uuid, p_member_ids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare
  g groups;
  expected int;
begin
  perform public._uid();
  if not public.is_group_organizer(p_group_id) then raise exception 'not_the_organizer'; end if;
  select * into g from groups where id = p_group_id;
  if g.payout_mode <> 'rotating' then raise exception 'not_a_rotating_group'; end if;
  if g.status <> 'draft' then raise exception 'group_already_started'; end if;

  select count(*) into expected from group_members
  where group_id = p_group_id and status = 'active' and contributes;
  if cardinality(p_member_ids) <> expected
     or (select count(distinct x) from unnest(p_member_ids) x) <> expected
     or exists (select 1 from unnest(p_member_ids) x
                where not exists (select 1 from group_members m
                                  where m.id = x and m.group_id = p_group_id and m.status = 'active' and m.contributes)) then
    raise exception 'positions_must_list_every_member_once';
  end if;

  update group_members set payout_position = null where group_id = p_group_id;
  update group_members m set payout_position = x.ord
  from unnest(p_member_ids) with ordinality as x(id, ord)
  where m.id = x.id;
  update groups set payout_order = 'manual' where id = p_group_id;
end $$;

-- Starts a draft group: fixes the rotation order and generates cycles and obligations.
create function public.start_group(p_group_id uuid, p_start_date date default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  g groups;
  v_start date;
  v_step interval;
  v_n int;
  v_missing text;
  c record;
begin
  if not public.is_group_organizer(p_group_id) then raise exception 'not_the_organizer'; end if;
  select * into g from groups where id = p_group_id for update;
  if g.status <> 'draft' then raise exception 'group_not_draft'; end if;

  v_start := coalesce(p_start_date, g.start_date, public._today());
  if v_start < public._today() then raise exception 'start_date_in_past'; end if;
  v_step := public._step(g.frequency);

  if g.payout_mode = 'rotating' then
    select count(*) into v_n from group_members where group_id = g.id and status = 'active' and contributes;
    if v_n < 2 then raise exception 'need_at_least_two_members'; end if;

    -- everyone in a rotation receives a turn, so everyone needs a receiving account
    select string_agg(p.full_name, ', ') into v_missing
    from group_members m join profiles p on p.id = m.user_id
    where m.group_id = g.id and m.status = 'active' and m.contributes and m.bank_account_id is null;
    if v_missing is not null then
      raise exception 'members_missing_bank_account' using detail = v_missing;
    end if;

    if g.payout_order = 'manual' then
      if exists (select 1 from group_members where group_id = g.id and status = 'active' and contributes
                 and payout_position is null) then
        raise exception 'payout_positions_not_set';
      end if;
    else
      update group_members set payout_position = null where group_id = g.id;
      update group_members m set payout_position = x.ord
      from (
        select id, row_number() over (
          order by case when g.payout_order = 'random' then random() end, joined_at, id) as ord
        from group_members
        where group_id = g.id and status = 'active' and contributes
      ) x
      where m.id = x.id;
    end if;

    -- one cycle per member; each member except that cycle's recipient owes the fixed amount
    insert into cycles (group_id, number, due_date, recipient_member_id)
    select g.id, m.payout_position, (v_start + (m.payout_position - 1) * v_step)::date, m.id
    from group_members m
    where m.group_id = g.id and m.status = 'active' and m.contributes;

    for c in select * from cycles where group_id = g.id loop
      insert into obligations (group_id, cycle_id, member_id, payee_member_id, amount_kobo, reference_code)
      select g.id, c.id, m.id,
             case when g.receiver_mode = 'direct' then c.recipient_member_id end,
             g.amount_kobo, public._new_ref('AJ')
      from group_members m
      where m.group_id = g.id and m.status = 'active' and m.contributes and m.id <> c.recipient_member_id;
    end loop;

    update groups set status = 'active', start_date = v_start, total_cycles = v_n,
                      end_date = (v_start + (v_n - 1) * v_step)::date
    where id = g.id;
  else
    if g.amount_mode <> 'open' and g.frequency <> 'once' then
      v_n := g.total_cycles;
      if v_n is null and g.end_date is not null then
        select count(*) into v_n
        from generate_series(v_start::timestamp, g.end_date::timestamp, v_step);
      end if;
      if v_n is null or v_n < 1 then raise exception 'total_cycles_required'; end if;

      insert into cycles (group_id, number, due_date)
      select g.id, i, (v_start + (i - 1) * v_step)::date from generate_series(1, v_n) i;

      update groups set status = 'active', start_date = v_start, total_cycles = v_n,
                        end_date = (v_start + (v_n - 1) * v_step)::date
      where id = g.id;

      perform public._generate_member_obligations(m.id)
      from group_members m where m.group_id = g.id and m.status = 'active';
    else
      update groups set status = 'active', start_date = v_start where id = g.id;
    end if;
  end if;

  perform public._log(g.id, 'group.started', null, jsonb_build_object('start_date', v_start, 'cycles', v_n));
  perform public._notify_group(g.id, 'group.started', jsonb_build_object('start_date', v_start), u);
end $$;

-- ---------------------------------------------------------------------------
-- Invite links
-- ---------------------------------------------------------------------------

-- The live code for a link, scrambled first if its time is up. Organizer only.
create function public.get_invite_code(p_group_id uuid, p_link_type public.invite_link_type default 'join')
returns public.invite_codes
language plpgsql security definer set search_path = public as $$
declare r invite_codes;
begin
  perform public._uid();
  if not public.is_group_organizer(p_group_id) then raise exception 'not_the_organizer'; end if;

  select * into r from invite_codes
  where group_id = p_group_id and link_type = p_link_type and revoked_at is null
  for update;
  if not found then raise exception 'no_link_for_group'; end if;

  if r.expires_at is not null and r.expires_at <= now() then
    update invite_codes set revoked_at = now(), revoke_reason = 'rotated' where id = r.id;
    r := public._issue_invite_code(p_group_id, p_link_type, r.rotation_interval, r.max_uses);
  end if;
  return r;
end $$;

-- New code now, with new or unchanged settings. Old link stops working.
create function public.regenerate_invite_code(
  p_group_id uuid,
  p_link_type public.invite_link_type default 'join',
  p_rotation_interval interval default null,
  p_max_uses int default null
) returns public.invite_codes
language plpgsql security definer set search_path = public as $$
declare
  old invite_codes;
  r invite_codes;
begin
  perform public._uid();
  if not public.is_group_organizer(p_group_id) then raise exception 'not_the_organizer'; end if;
  if p_link_type = 'contribute' and (select receiver_mode from groups where id = p_group_id) <> 'holder' then
    raise exception 'contribute_links_need_a_holder';
  end if;
  update invite_codes set revoked_at = now(), revoke_reason = 'regenerated'
  where group_id = p_group_id and link_type = p_link_type and revoked_at is null
  returning * into old;
  r := public._issue_invite_code(p_group_id, p_link_type, p_rotation_interval, p_max_uses);
  perform public._log(p_group_id, 'invite.regenerated',
    jsonb_build_object('link_type', p_link_type),
    jsonb_build_object('rotation_interval', p_rotation_interval, 'max_uses', p_max_uses));
  return r;
end $$;

-- What a join or contribute link shows before anyone signs in. Safe for anonymous callers.
create function public.preview_invite(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  ic invite_codes;
  g groups;
  v_reason text;
  v_held bigint;
  v_bank bank_accounts;
  v_result jsonb;
begin
  select * into ic from invite_codes where code = public._normalize_code(p_code);
  if not found then
    return jsonb_build_object('valid', false, 'reason', 'not_found');
  end if;
  select * into g from groups where id = ic.group_id;

  v_reason := case
    when g.status in ('completed', 'cancelled') then 'closed'
    when ic.revoked_at is not null or (ic.expires_at is not null and ic.expires_at <= now()) then 'expired'
    when ic.max_uses is not null and ic.use_count >= ic.max_uses then 'used_up'
    when ic.link_type = 'join' and g.payout_mode = 'rotating' and g.status = 'active' then 'already_started'
    when ic.link_type = 'contribute' and g.status <> 'active' then 'not_started'
    else 'ok' end;

  v_result := jsonb_build_object(
    'valid', v_reason = 'ok',
    'reason', v_reason,
    'link_type', ic.link_type,
    'expires_at', ic.expires_at,
    'group', jsonb_build_object(
      'id', g.id, 'name', g.name, 'description', g.description, 'template', g.template,
      'receiver_mode', g.receiver_mode, 'payout_mode', g.payout_mode,
      'amount_mode', g.amount_mode, 'amount_kobo', g.amount_kobo, 'frequency', g.frequency,
      'target_kobo', g.target_kobo, 'start_date', g.start_date, 'status', g.status,
      'require_join_approval', g.require_join_approval,
      'organizer_name', (select p.full_name from group_members m join profiles p on p.id = m.user_id
                         where m.group_id = g.id and m.is_organizer and m.status = 'active' limit 1),
      'member_count', (select count(*) from group_members where group_id = g.id and status = 'active')));

  -- contribute links show where to pay, and progress when the group is fully visible
  if ic.link_type = 'contribute' and v_reason = 'ok' then
    select * into v_bank from bank_accounts where id = g.holder_bank_account_id;
    v_result := v_result || jsonb_build_object('payment', jsonb_build_object(
      'bank_name', v_bank.bank_name, 'account_number', v_bank.account_number,
      'account_name', v_bank.account_name,
      'bank_changed_recently', coalesce(g.holder_bank_changed_at > now() - interval '7 days', false)));
    if g.visibility = 'full' then
      select coalesce(sum(e.amount_kobo), 0) into v_held
      from ledger_entries e join ledger_accounts a on a.id = e.ledger_account_id
      where a.group_id = g.id and a.kind in ('pool', 'member_balance');
      v_result := v_result || jsonb_build_object('progress',
        jsonb_build_object('held_kobo', v_held, 'target_kobo', g.target_kobo));
    end if;
  end if;
  return v_result;
end $$;

create function public._check_code_rate_limit(u uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from code_attempts
      where user_id = u and not succeeded and created_at > now() - interval '15 minutes') >= 10 then
    raise exception 'too_many_attempts';
  end if;
end $$;

-- Join a group from a join link. Approval-required groups put the member in pending.
create function public.join_with_code(p_code text, p_bank_account_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  ic invite_codes;
  g groups;
  m group_members;
  v_member uuid;
  v_status member_status;
begin
  perform public._check_code_rate_limit(u);

  select * into ic from invite_codes where code = public._normalize_code(p_code) for update;
  if not found then
    -- returned, not raised, so the failed attempt is kept and counts toward the rate limit
    insert into code_attempts (user_id, succeeded) values (u, false);
    return jsonb_build_object('error', 'invalid_code');
  end if;
  if ic.link_type <> 'join' then raise exception 'wrong_link_type'; end if;

  select * into g from groups where id = ic.group_id for update;
  if g.status in ('completed', 'cancelled') then raise exception 'group_closed'; end if;

  select * into m from group_members where group_id = g.id and user_id = u;
  if found and m.status in ('active', 'pending') then
    return jsonb_build_object('group_id', g.id, 'member_id', m.id, 'status', m.status, 'already_member', true);
  end if;
  if found and m.status = 'removed' then raise exception 'removed_from_group'; end if;

  if ic.revoked_at is not null or (ic.expires_at is not null and ic.expires_at <= now()) then
    raise exception 'code_expired';
  end if;
  if ic.max_uses is not null and ic.use_count >= ic.max_uses then raise exception 'code_used_up'; end if;
  if g.payout_mode = 'rotating' and g.status = 'active' then raise exception 'group_already_started'; end if;
  if p_bank_account_id is not null then perform public._my_active_bank(p_bank_account_id); end if;

  v_status := case when g.require_join_approval then 'pending' else 'active' end;
  v_member := public._add_member(g.id, u, v_status, false, true, p_bank_account_id);
  update invite_codes set use_count = use_count + 1 where id = ic.id;
  insert into code_attempts (user_id, succeeded) values (u, true);

  if v_status = 'active' then
    perform public._generate_member_obligations(v_member);
  end if;
  perform public._notify_managers(g.id,
    case when v_status = 'active' then 'member.joined' else 'member.requested' end,
    jsonb_build_object('member_id', v_member), u);
  return jsonb_build_object('group_id', g.id, 'member_id', v_member, 'status', v_status, 'already_member', false);
end $$;

-- From an expired join link: ask the organizer to let you in.
create function public.request_to_join(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  ic invite_codes;
  g groups;
  m group_members;
  v_member uuid;
begin
  perform public._check_code_rate_limit(u);
  select * into ic from invite_codes where code = public._normalize_code(p_code) and link_type = 'join';
  if not found then
    insert into code_attempts (user_id, succeeded) values (u, false);
    return jsonb_build_object('error', 'invalid_code');
  end if;
  select * into g from groups where id = ic.group_id;
  if g.status in ('completed', 'cancelled') then raise exception 'group_closed'; end if;
  if g.payout_mode = 'rotating' and g.status = 'active' then raise exception 'group_already_started'; end if;

  select * into m from group_members where group_id = g.id and user_id = u;
  if found and m.status in ('active', 'pending') then
    return jsonb_build_object('group_id', g.id, 'member_id', m.id, 'status', m.status, 'already_member', true);
  end if;
  if found and m.status = 'removed' then raise exception 'removed_from_group'; end if;

  v_member := public._add_member(g.id, u, 'pending', false, true, null);
  perform public._notify_managers(g.id, 'member.requested', jsonb_build_object('member_id', v_member), u);
  return jsonb_build_object('group_id', g.id, 'member_id', v_member, 'status', 'pending', 'already_member', false);
end $$;

-- Approve, decline or remove a member.
create function public.set_member_status(p_member_id uuid, p_status public.member_status) returns void
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  m group_members;
  g groups;
begin
  select * into m from group_members where id = p_member_id for update;
  if not found then raise exception 'member_not_found'; end if;
  if not public.is_group_organizer(m.group_id) then raise exception 'not_the_organizer'; end if;
  select * into g from groups where id = m.group_id;

  if p_status not in ('active', 'removed') then raise exception 'invalid_status'; end if;
  if m.user_id = u then raise exception 'cannot_change_own_membership'; end if;
  if m.id = g.holder_member_id then raise exception 'cannot_remove_holder'; end if;
  if p_status = 'active' and m.status <> 'pending' then raise exception 'member_not_pending'; end if;
  if p_status = 'active' and g.payout_mode = 'rotating' and g.status = 'active' then
    raise exception 'group_already_started';
  end if;
  if p_status = 'removed' and g.payout_mode = 'rotating' and g.status = 'active' and m.status = 'active' then
    raise exception 'cannot_remove_after_start';
  end if;

  update group_members set status = p_status where id = m.id;
  if p_status = 'active' then
    perform public._generate_member_obligations(m.id);
  end if;
  perform public._log(g.id, 'member.' || p_status::text, to_jsonb(m.status), jsonb_build_object('member_id', m.id));
  perform public._notify(m.user_id, case when p_status = 'active' then 'member.approved' else 'member.removed' end,
                         jsonb_build_object('group_id', g.id));
end $$;

-- A member's own per-group preferences.
create function public.update_my_membership(
  p_group_id uuid, p_show_anonymous boolean default null, p_contributes boolean default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  m group_members;
  g groups;
begin
  select * into m from group_members where group_id = p_group_id and user_id = u and status = 'active';
  if not found then raise exception 'not_a_member'; end if;
  select * into g from groups where id = p_group_id;
  if p_contributes is not null and p_contributes <> m.contributes
     and (g.payout_mode = 'rotating' and g.status <> 'draft') then
    raise exception 'group_already_started';
  end if;
  update group_members
     set show_anonymous = coalesce(p_show_anonymous, show_anonymous),
         contributes = coalesce(p_contributes, contributes)
   where id = m.id;
end $$;

create function public.mark_notifications_read(p_ids uuid[] default null) returns int
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  n int;
begin
  update notifications set read_at = now()
  where user_id = u and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics n = row_count;
  return n;
end $$;
