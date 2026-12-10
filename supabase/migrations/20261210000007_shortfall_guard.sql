-- AjoPay: guarded shortfalls (decided 10 Dec 2026).
--
-- Problem: reversing (or rejecting via dispute) a payment that was already confirmed takes the money back
-- out of the record. If that money was already spent or paid out, Held would go negative.
-- Decision: allow the correction, because the record must stay true, but only with these guards:
--   1. Only through a dispute. reverse_transaction refuses with shortfall_needs_dispute, and opening a
--      dispute now notifies the payer and receiver too, so the payer is told and can respond.
--   2. The organizer accepts the exact amount: resolve_dispute(..., p_accept_shortfall_kobo) must equal the
--      shortfall (get_reversal_shortfall shows it first), else shortfall_not_accepted.
--   3. Every member is notified (group.shortfall) and it is written to the audit log (shortfall.created).
--   4. No money goes out while short: payouts, withdrawals and expenses already fail when the account
--      they come from is below zero (_post_ledger / record_payout checks). Tested in flows.sql.
--   5. Screens show held_kobo >= 0 plus shortfall_kobo, never a negative Held; the shortfall clears itself
--      as new confirmed money comes in.
-- Peer-to-peer circles are not affected: there, member balances are positions and are negative by design.

-- ---------------------------------------------------------------------------
-- Shortfall a reversal of this transaction would ADD (holder groups, pool and savings balances only)
-- ---------------------------------------------------------------------------
create function public._reversal_shortfall(p_tx uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(greatest(0, greatest(0, -(b.bal - b.amt)) - greatest(0, -b.bal))), 0)::bigint
  from (
    select a.id,
           (select coalesce(sum(x.amount_kobo), 0) from ledger_entries x where x.ledger_account_id = a.id) as bal,
           sum(e.amount_kobo) as amt
    from ledger_entries e
    join ledger_accounts a on a.id = e.ledger_account_id
    join groups g on g.id = a.group_id
    where e.transaction_id = p_tx and g.receiver_mode = 'holder' and a.kind in ('pool', 'member_balance')
    group by a.id
  ) b
$$;

-- For the organizer's confirmation screen: how short the group would be if this payment is taken out.
create function public.get_reversal_shortfall(p_transaction_id uuid) returns bigint
language plpgsql stable security definer set search_path = public as $$
declare t transactions;
begin
  perform public._uid();
  select * into t from transactions where id = p_transaction_id;
  if not found then raise exception 'transaction_not_found'; end if;
  if not public.is_group_organizer(t.group_id) then raise exception 'not_the_organizer'; end if;
  return public._reversal_shortfall(t.id);
end $$;

-- ---------------------------------------------------------------------------
-- Guard 5: totals never show a negative Held
-- ---------------------------------------------------------------------------
create or replace function public._group_totals(p_group uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with acc as (
    select a.kind,
           (select coalesce(sum(e.amount_kobo), 0) from ledger_entries e where e.ledger_account_id = a.id) as bal
    from ledger_accounts a
    where a.group_id = p_group
  )
  select jsonb_build_object(
    'held_kobo', coalesce((select sum(greatest(bal, 0)) from acc where kind in ('pool', 'member_balance')), 0),
    'shortfall_kobo', coalesce((select sum(greatest(-bal, 0)) from acc where kind in ('pool', 'member_balance')), 0),
    'awaiting_kobo', coalesce((
      select sum(amount_kobo) from transactions
      where group_id = p_group and type = 'contribution' and status = 'claimed'), 0),
    'awaiting_count', (
      select count(*) from transactions
      where group_id = p_group and type = 'contribution' and status = 'claimed'),
    'disputed_count', (select count(*) from transactions where group_id = p_group and status = 'disputed'),
    'spent_kobo', coalesce((select sum(bal) from acc where kind = 'expenses'), 0),
    'target_kobo', (select target_kobo from groups where id = p_group))
$$;

-- ---------------------------------------------------------------------------
-- Guard 1: a correction that would leave the group short cannot be done as a quiet reversal
-- ---------------------------------------------------------------------------
create or replace function public.reverse_transaction(p_transaction_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  t transactions;
begin
  if p_reason is null or length(trim(p_reason)) < 3 then raise exception 'reason_required'; end if;
  select * into t from transactions where id = p_transaction_id for update;
  if not found then raise exception 'transaction_not_found'; end if;
  if not public.is_group_organizer(t.group_id) then raise exception 'not_the_organizer'; end if;
  if t.status <> 'confirmed' then raise exception 'only_confirmed_can_be_reversed'; end if;
  if public._reversal_shortfall(t.id) > 0 then
    raise exception 'shortfall_needs_dispute' using detail = public._reversal_shortfall(t.id)::text;
  end if;

  perform public._post_ledger(t.id, -1);
  update transactions set status = 'reversed', rejected_reason = trim(p_reason) where id = t.id;
  perform public._settle_obligation(t.obligation_id);
  perform public._log(t.group_id, 'transaction.reversed', jsonb_build_object('transaction_id', t.id),
                      jsonb_build_object('reason', trim(p_reason)));
  perform public._notify_group(t.group_id, 'transaction.reversed',
    jsonb_build_object('transaction_id', t.id, 'reason', trim(p_reason)), u);
end $$;

-- Guard 1 (continued): the payer and receiver hear about a dispute, not only the managers.
create or replace function public.raise_dispute(p_transaction_id uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  t transactions;
  d uuid;
begin
  if p_reason is null or length(trim(p_reason)) < 3 then raise exception 'reason_required'; end if;
  select * into t from transactions where id = p_transaction_id for update;
  if not found then raise exception 'transaction_not_found'; end if;
  if not (t.created_by = u
          or t.payer_contributor_id = public.my_contributor_id()
          or public.is_my_member(t.recipient_member_id)
          or public.is_group_organizer(t.group_id)) then
    raise exception 'not_a_party';
  end if;
  if t.status not in ('claimed', 'confirmed') then raise exception 'cannot_dispute_in_this_state'; end if;

  insert into disputes (transaction_id, status_before, raised_by, reason)
  values (t.id, t.status, u, trim(p_reason))
  returning id into d;
  update transactions set status = 'disputed' where id = t.id;

  perform public._notify(p.user_id, 'dispute.opened',
    jsonb_build_object('group_id', t.group_id, 'dispute_id', d, 'transaction_id', t.id, 'reason', trim(p_reason)))
  from (
    select m.user_id from group_members m join groups g on g.id = m.group_id
    where m.group_id = t.group_id and m.status = 'active' and (m.is_organizer or g.holder_member_id = m.id)
    union select c.user_id from contributors c where c.id = t.payer_contributor_id
    union select t.created_by
    union select m.user_id from group_members m where m.id = t.recipient_member_id
  ) p
  where p.user_id is not null and p.user_id <> u;
  return d;
end $$;

-- ---------------------------------------------------------------------------
-- Guards 2 and 3: resolving against an already-confirmed payment that leaves the group short
-- requires the organizer to accept the exact amount, and tells every member.
-- (New parameter, so the function is replaced and re-granted.)
-- ---------------------------------------------------------------------------
drop function public.resolve_dispute(uuid, public.txn_status, text);

create function public.resolve_dispute(
  p_dispute_id uuid,
  p_outcome public.txn_status,
  p_resolution text,
  p_accept_shortfall_kobo bigint default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  d disputes;
  t transactions;
  v_short bigint := 0;
begin
  if p_outcome not in ('confirmed', 'rejected') then raise exception 'outcome_must_be_confirmed_or_rejected'; end if;
  if p_resolution is null or length(trim(p_resolution)) < 3 then raise exception 'resolution_required'; end if;
  select * into d from disputes where id = p_dispute_id for update;
  if not found or d.status <> 'open' then raise exception 'dispute_not_open'; end if;
  select * into t from transactions where id = d.transaction_id for update;
  if not public.is_group_organizer(t.group_id) then raise exception 'not_the_organizer'; end if;

  if p_outcome = 'confirmed' then
    update transactions
       set status = 'confirmed', confirmed_at = coalesce(confirmed_at, now()), confirmed_by = coalesce(confirmed_by, u)
     where id = t.id;
    if d.status_before = 'claimed' then
      perform public._post_ledger(t.id);
    end if;
  else
    if d.status_before = 'confirmed' then
      v_short := public._reversal_shortfall(t.id);
      if v_short > 0 and p_accept_shortfall_kobo is distinct from v_short then
        raise exception 'shortfall_not_accepted' using detail = v_short::text;
      end if;
      perform public._post_ledger(t.id, -1);
    end if;
    update transactions set status = 'rejected', rejected_reason = trim(p_resolution) where id = t.id;
  end if;
  perform public._settle_obligation(t.obligation_id);

  update disputes set status = 'resolved', resolution = trim(p_resolution), resolved_by = u, resolved_at = now()
  where id = d.id;
  perform public._log(t.group_id, 'dispute.resolved', jsonb_build_object('dispute_id', d.id),
                      jsonb_build_object('outcome', p_outcome, 'resolution', trim(p_resolution)));

  if v_short > 0 then
    perform public._log(t.group_id, 'shortfall.created',
      jsonb_build_object('transaction_id', t.id, 'dispute_id', d.id),
      jsonb_build_object('shortfall_kobo', v_short, 'reason', trim(p_resolution)));
    perform public._notify_group(t.group_id, 'group.shortfall',
      jsonb_build_object('shortfall_kobo', v_short, 'transaction_id', t.id, 'reason', trim(p_resolution)), u);
  end if;

  perform public._notify(p.user_id, 'dispute.resolved',
    jsonb_build_object('group_id', t.group_id, 'dispute_id', d.id, 'outcome', p_outcome))
  from (select d.raised_by as user_id
        union select c.user_id from contributors c where c.id = t.payer_contributor_id
        union select m.user_id from group_members m where m.id = t.recipient_member_id) p
  where p.user_id is not null and p.user_id <> u;

  return jsonb_build_object('dispute_id', d.id, 'outcome', p_outcome, 'shortfall_kobo', v_short);
end $$;

-- ---------------------------------------------------------------------------
-- Guard 5 (continued): the public contribute-link progress. (Home screen holding cards are built from
-- _group_totals, so they already carry held_kobo >= 0 and shortfall_kobo.)
-- ---------------------------------------------------------------------------
create or replace function public.preview_invite(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  ic invite_codes;
  g groups;
  v_reason text;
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
      v_result := v_result || jsonb_build_object('progress', jsonb_build_object(
        'held_kobo', (public._group_totals(g.id) ->> 'held_kobo')::bigint, 'target_kobo', g.target_kobo));
    end if;
  end if;
  return v_result;
end $$;

-- ---------------------------------------------------------------------------
-- Privileges (later migrations get none by default; see 000005)
-- ---------------------------------------------------------------------------
revoke execute on function public._reversal_shortfall(uuid) from public, anon, authenticated;
grant execute on function public.resolve_dispute(uuid, public.txn_status, text, bigint) to authenticated;
grant execute on function public.get_reversal_shortfall(uuid) to authenticated;
