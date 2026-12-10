-- AjoPay: read functions for the app's screens.
-- Every value a member sees is filtered here, on the server, by the group's visibility level.
--
-- Effective visibility: organizer and holder ("managers") always get 'full'; everyone else gets
-- the group's setting. Each member always sees their own record in full.
--   count        members list = me + holder; other people's activity hidden
--   names        + every member's name
--   names_status + each member's state, rotation cells, other people's confirmed activity (no amounts)
--   full         + paid / owed / balance per member and amounts in activity
-- Members with show_anonymous appear as 'Anonymous' to non-managers (holder and organizer
-- names are always shown).
--
-- Definitions:
--   owed_kobo     open obligations whose state is due or overdue (a claimed one is not owed, it is claimed)
--   claimed_kobo  my contributions still waiting for the receiver (claimed or disputed)
--   balance_kobo  my ledger balance account: savings in 'individual' groups, my net position in a
--                 peer-to-peer circle (paid in minus received), 0 in pooled groups
--   member state  the most urgent of their obligations: overdue > disputed > due > claimed > scheduled,
--                 'up_to_date' when all are settled; groups without a schedule use
--                 claimed | contributed | none

-- ---------------------------------------------------------------------------
-- Helpers (internal: not granted to clients)
-- ---------------------------------------------------------------------------

-- paid | waived | disputed | claimed | overdue | due | scheduled
create function public._obligation_state(
  p_status public.obligation_status, p_obligation uuid, p_due date
) returns text
language sql stable security definer set search_path = public as $$
  select case
    when p_status = 'paid' then 'paid'
    when p_status = 'waived' then 'waived'
    when exists (select 1 from transactions where obligation_id = p_obligation and status = 'disputed') then 'disputed'
    when exists (select 1 from transactions where obligation_id = p_obligation and status = 'claimed') then 'claimed'
    when p_due < public._today() then 'overdue'
    when p_due <= public._today() + 3 then 'due'
    else 'scheduled' end
$$;

-- A member's name as the caller may see it. p_reveal = caller manages the group (or is a party
-- to the row being shown). The caller's own name, the holder and the organizer are never hidden.
create function public._display_name(p_member uuid, p_reveal boolean) returns text
language sql stable security definer set search_path = public as $$
  select case
    when m.show_anonymous and not p_reveal and not m.is_organizer
         and m.id is distinct from g.holder_member_id
         and m.user_id is distinct from auth.uid()
    then 'Anonymous' else p.full_name end
  from group_members m
  join profiles p on p.id = m.user_id
  join groups g on g.id = m.group_id
  where m.id = p_member
$$;

-- Money figures for one membership.
create function public._member_numbers(p_member uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'paid_kobo', coalesce((
      select sum(amount_kobo) from transactions
      where payer_member_id = p_member and type = 'contribution' and status = 'confirmed'), 0),
    'claimed_kobo', coalesce((
      select sum(amount_kobo) from transactions
      where payer_member_id = p_member and type = 'contribution' and status in ('claimed', 'disputed')), 0),
    'owed_kobo', coalesce((
      select sum(o.amount_kobo) from obligations o join cycles c on c.id = o.cycle_id
      where o.member_id = p_member and o.status = 'open'
        and public._obligation_state(o.status, o.id, c.due_date) in ('due', 'overdue')), 0),
    'received_kobo', coalesce((
      select sum(t.amount_kobo) from transactions t join groups g on g.id = t.group_id
      where t.recipient_member_id = p_member and t.status = 'confirmed'
        and (t.type in ('payout', 'withdrawal') or (t.type = 'contribution' and g.receiver_mode = 'direct'))), 0),
    'balance_kobo', coalesce((
      select sum(e.amount_kobo) from ledger_entries e join ledger_accounts a on a.id = e.ledger_account_id
      where a.kind = 'member_balance' and a.member_id = p_member), 0))
$$;

create function public._member_state(p_member uuid) returns text
language sql stable security definer set search_path = public as $$
  with s as (
    select public._obligation_state(o.status, o.id, c.due_date) as st
    from obligations o join cycles c on c.id = o.cycle_id
    where o.member_id = p_member)
  select case
    when exists (select 1 from s) then coalesce(
      (select st from s where st not in ('paid', 'waived')
       order by array_position(array['overdue', 'disputed', 'due', 'claimed', 'scheduled'], st)
       limit 1),
      'up_to_date')
    when exists (select 1 from transactions where payer_member_id = p_member and type = 'contribution'
                 and status in ('claimed', 'disputed')) then 'claimed'
    when exists (select 1 from transactions where payer_member_id = p_member and type = 'contribution'
                 and status = 'confirmed') then 'contributed'
    else 'none' end
$$;

-- One obligation as the payer sees it. The payee's real name is shown: the payer needs it to pay.
create function public._obligation_json(p_obligation uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'obligation_id', o.id,
    'cycle_id', c.id,
    'cycle_number', c.number,
    'due_date', c.due_date,
    'amount_kobo', o.amount_kobo,
    'reference_code', o.reference_code,
    'state', public._obligation_state(o.status, o.id, c.due_date),
    'payee', case when o.payee_member_id is not null then jsonb_build_object(
               'member_id', o.payee_member_id,
               'name', (select p.full_name from group_members pm join profiles p on p.id = pm.user_id
                        where pm.id = o.payee_member_id)) end)
  from obligations o join cycles c on c.id = o.cycle_id
  where o.id = p_obligation
$$;

-- Earliest open obligation that has not been claimed yet.
create function public._next_obligation(p_member uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select public._obligation_json(o.id)
  from obligations o join cycles c on c.id = o.cycle_id
  where o.member_id = p_member and o.status = 'open'
    and not exists (select 1 from transactions t where t.obligation_id = o.id and t.status in ('claimed', 'disputed'))
  order by c.due_date, c.number
  limit 1
$$;

-- Held / awaiting / spent for a holder group. Shown to every member of a holder group.
create function public._group_totals(p_group uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'held_kobo', coalesce((
      select sum(e.amount_kobo) from ledger_entries e join ledger_accounts a on a.id = e.ledger_account_id
      where a.group_id = p_group and a.kind in ('pool', 'member_balance')), 0),
    'awaiting_kobo', coalesce((
      select sum(amount_kobo) from transactions
      where group_id = p_group and type = 'contribution' and status = 'claimed'), 0),
    'awaiting_count', (
      select count(*) from transactions
      where group_id = p_group and type = 'contribution' and status = 'claimed'),
    'disputed_count', (select count(*) from transactions where group_id = p_group and status = 'disputed'),
    'spent_kobo', coalesce((
      select sum(e.amount_kobo) from ledger_entries e join ledger_accounts a on a.id = e.ledger_account_id
      where a.group_id = p_group and a.kind = 'expenses'), 0),
    'target_kobo', (select target_kobo from groups where id = p_group))
$$;

-- ---------------------------------------------------------------------------
-- Group detail screen
-- ---------------------------------------------------------------------------
create function public.get_group_overview(p_group_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  u uuid := public._uid();
  g groups;
  m group_members;
  v_manager boolean;
  v_rank int;
  v_group jsonb;
  v_holder jsonb;
  v_me jsonb;
  v_members jsonb;
  v_cycles jsonb;
  v_activity jsonb;
  v_pending jsonb;
begin
  select * into m from group_members
  where group_id = p_group_id and user_id = u and status in ('active', 'pending');
  if not found then raise exception 'not_a_member'; end if;
  select * into g from groups where id = p_group_id;

  v_manager := m.status = 'active' and (m.is_organizer or m.id = g.holder_member_id) is true;
  v_rank := case when v_manager then 4 else public._visibility_rank(g.visibility) end;

  v_group := jsonb_build_object(
    'id', g.id, 'name', g.name, 'description', g.description, 'template', g.template,
    'receiver_mode', g.receiver_mode, 'payout_mode', g.payout_mode, 'payout_order', g.payout_order,
    'visibility', g.visibility, 'amount_mode', g.amount_mode, 'amount_kobo', g.amount_kobo,
    'frequency', g.frequency, 'total_cycles', g.total_cycles, 'target_kobo', g.target_kobo,
    'start_date', g.start_date, 'end_date', g.end_date,
    'require_join_approval', g.require_join_approval, 'status', g.status, 'created_at', g.created_at,
    'member_count', (select count(*) from group_members where group_id = g.id and status = 'active'),
    'holder_bank_changed_recently', coalesce(g.holder_bank_changed_at > now() - interval '7 days', false));

  if g.holder_member_id is not null then
    select jsonb_build_object('member_id', h.id, 'name', p.full_name, 'is_me', h.user_id = u)
    into v_holder
    from group_members h join profiles p on p.id = h.user_id
    where h.id = g.holder_member_id;
  end if;

  -- waiting for approval: basic details only
  if m.status = 'pending' then
    return jsonb_build_object(
      'group', v_group,
      'holder', v_holder,
      'me', jsonb_build_object('member_id', m.id, 'status', m.status, 'requested_at', m.joined_at));
  end if;

  v_me := jsonb_build_object(
    'member_id', m.id,
    'status', m.status,
    'is_organizer', m.is_organizer,
    'is_holder', m.id is not distinct from g.holder_member_id,
    'is_manager', v_manager,
    'effective_visibility', (array['count', 'names', 'names_status', 'full'])[v_rank],
    'contributes', m.contributes,
    'show_anonymous', m.show_anonymous,
    'payout_position', m.payout_position,
    'pay_reference', m.pay_reference,
    'joined_at', m.joined_at,
    'bank_account', (select jsonb_build_object('id', b.id, 'bank_name', b.bank_name,
                                               'account', public._last4(b.account_number))
                     from bank_accounts b where b.id = m.bank_account_id),
    'state', public._member_state(m.id),
    'next_obligation', public._next_obligation(m.id),
    'obligations', (select coalesce(jsonb_agg(public._obligation_json(o.id) order by c.due_date, c.number), '[]'::jsonb)
                    from obligations o join cycles c on c.id = o.cycle_id where o.member_id = m.id),
    'to_confirm_count', (select count(*) from transactions
                         where recipient_member_id = m.id and status = 'claimed')
  ) || public._member_numbers(m.id);

  -- members, filtered by visibility
  select coalesce(jsonb_agg(s.j order by s.payout_position nulls last, s.joined_at), '[]'::jsonb)
  into v_members
  from (
    select x.payout_position, x.joined_at,
      jsonb_build_object(
        'member_id', x.id,
        'name', public._display_name(x.id, v_manager),
        'is_me', x.user_id = u,
        'is_organizer', x.is_organizer,
        'is_holder', x.id is not distinct from g.holder_member_id,
        'contributes', x.contributes,
        'payout_position', x.payout_position)
      || case when v_rank >= 3 or x.user_id = u
              then jsonb_build_object('state', public._member_state(x.id)) else '{}'::jsonb end
      || case when v_rank >= 4 or x.user_id = u
              then public._member_numbers(x.id) else '{}'::jsonb end as j
    from group_members x
    where x.group_id = g.id and x.status = 'active'
      and (v_rank >= 2 or x.user_id = u or x.id is not distinct from g.holder_member_id)
  ) s;

  -- rotation grid
  if g.payout_mode = 'rotating' then
    select coalesce(jsonb_agg(cy.j order by cy.number), '[]'::jsonb)
    into v_cycles
    from (
      select c.number, jsonb_build_object(
        'cycle_id', c.id,
        'number', c.number,
        'due_date', c.due_date,
        'recipient', jsonb_build_object(
          'member_id', c.recipient_member_id,
          'is_me', rm.user_id = u,
          'name', case when v_rank >= 2 or rm.user_id = u or rm.id is not distinct from g.holder_member_id
                       then public._display_name(rm.id, v_manager) end),
        'payout_state', case
          when g.receiver_mode = 'direct' then
            case when st.expected_count > 0 and st.paid_count = st.expected_count then 'received'
                 when c.due_date > public._today() then 'upcoming'
                 else 'collecting' end
          else coalesce(
            (select case t.status when 'confirmed' then 'received' when 'claimed' then 'sent' else 'disputed' end
             from transactions t
             where t.group_id = g.id and t.type = 'payout' and t.recipient_member_id = c.recipient_member_id
               and t.status in ('confirmed', 'claimed', 'disputed')
             order by t.claimed_at desc limit 1),
            case when c.due_date > public._today() then 'upcoming' else 'pending' end) end,
        'expected_count', st.expected_count,
        'paid_count', st.paid_count,
        'expected_kobo', st.expected_kobo,
        'collected_kobo', st.collected_kobo,
        'cells', (
          select coalesce(jsonb_agg(jsonb_build_object(
                   'member_id', o.member_id,
                   'is_me', om.user_id = u,
                   'name', public._display_name(o.member_id, v_manager),
                   'state', public._obligation_state(o.status, o.id, c.due_date))
                 order by om.payout_position), '[]'::jsonb)
          from obligations o join group_members om on om.id = o.member_id
          where o.cycle_id = c.id and (v_rank >= 3 or om.user_id = u))) as j
      from cycles c
      join group_members rm on rm.id = c.recipient_member_id
      cross join lateral (
        select count(*) as expected_count,
               count(*) filter (where o.status = 'paid') as paid_count,
               coalesce(sum(o.amount_kobo), 0) as expected_kobo,
               coalesce((select sum(t.amount_kobo)
                         from transactions t join obligations o2 on o2.id = t.obligation_id
                         where o2.cycle_id = c.id and t.status = 'confirmed'), 0) as collected_kobo
        from obligations o where o.cycle_id = c.id
      ) st
      where c.group_id = g.id
    ) cy;
  end if;

  -- last 50 transactions
  select coalesce(jsonb_agg(a.j order by a.claimed_at desc), '[]'::jsonb)
  into v_activity
  from (
    select t.claimed_at, jsonb_build_object(
      'transaction_id', t.id,
      'type', t.type,
      'status', t.status,
      'amount_kobo', case when v_manager or v.mine or t.type = 'expense' or v_rank >= 4 then t.amount_kobo end,
      'reference_code', t.reference_code,
      'payer_name', case
        when t.type <> 'contribution' then null
        when t.is_anonymous and not (v_manager or v.mine) then 'Anonymous'
        when t.payer_member_id is not null then public._display_name(t.payer_member_id, v_manager or v.mine)
        else coalesce(t.payer_display_name, pc.name) end,
      'recipient_name', case when t.recipient_member_id is not null
                             then public._display_name(t.recipient_member_id, v_manager or v.mine) end,
      'is_mine', v.mine,
      'is_guest', t.type = 'contribution' and t.payer_member_id is null,
      'self_recorded', t.self_recorded,
      'note', case when v_manager or v.mine or t.type = 'expense' then t.note end,
      'rejected_reason', case when v_manager or v.mine then t.rejected_reason end,
      'has_attachment', exists (select 1 from attachments at where at.transaction_id = t.id),
      'claimed_at', t.claimed_at,
      'confirmed_at', t.confirmed_at) as j
    from transactions t
    left join group_members pm on pm.id = t.payer_member_id
    left join group_members rm on rm.id = t.recipient_member_id
    left join contributors pc on pc.id = t.payer_contributor_id
    cross join lateral (
      select coalesce(t.created_by = u or pm.user_id = u or rm.user_id = u or pc.user_id = u, false) as mine
    ) v
    where t.group_id = g.id
      and (v_manager or v.mine or t.type = 'expense'
           or (v_rank >= 3 and t.status in ('confirmed', 'reversed')))
    order by t.claimed_at desc
    limit 50
  ) a;

  if m.is_organizer then
    select coalesce(jsonb_agg(jsonb_build_object(
             'member_id', x.id, 'name', p.full_name, 'email', p.email, 'requested_at', x.joined_at)
           order by x.joined_at), '[]'::jsonb)
    into v_pending
    from group_members x join profiles p on p.id = x.user_id
    where x.group_id = g.id and x.status = 'pending';
  end if;

  return jsonb_build_object(
    'group', v_group,
    'holder', v_holder,
    'me', v_me,
    'totals', case when g.receiver_mode = 'holder' then public._group_totals(g.id) end,
    'members', v_members,
    'cycles', v_cycles,
    'activity', v_activity,
    'pending_members', v_pending);
end $$;

-- ---------------------------------------------------------------------------
-- Home screen
-- ---------------------------------------------------------------------------
create function public.get_my_dashboard() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  u uuid := public._uid();
  v_saving jsonb;
  v_holding jsonb;
  v_pending jsonb;
  v_to_pay jsonb;
  v_to_confirm jsonb;
  v_disputes jsonb;
  v_totals jsonb;
begin
  -- groups I belong to (a holder who only holds appears under holding only)
  select coalesce(jsonb_agg(s.j order by s.created_at desc), '[]'::jsonb)
  into v_saving
  from (
    select g.created_at, jsonb_build_object(
      'group_id', g.id, 'name', g.name, 'template', g.template, 'status', g.status,
      'receiver_mode', g.receiver_mode, 'payout_mode', g.payout_mode,
      'amount_mode', g.amount_mode, 'amount_kobo', g.amount_kobo, 'frequency', g.frequency,
      'member_id', m.id, 'is_organizer', m.is_organizer, 'contributes', m.contributes,
      'state', public._member_state(m.id),
      'next_obligation', public._next_obligation(m.id),
      'my_turn', (select jsonb_build_object('cycle_number', c.number, 'due_date', c.due_date)
                  from cycles c where c.recipient_member_id = m.id)
    ) || public._member_numbers(m.id) as j
    from group_members m join groups g on g.id = m.group_id
    where m.user_id = u and m.status = 'active' and g.status in ('draft', 'active')
      and (m.contributes or m.id is distinct from g.holder_member_id)
  ) s;

  select coalesce(jsonb_agg(s.j order by s.created_at desc), '[]'::jsonb)
  into v_holding
  from (
    select g.created_at, jsonb_build_object(
      'group_id', g.id, 'name', g.name, 'template', g.template, 'status', g.status,
      'payout_mode', g.payout_mode, 'is_organizer', m.is_organizer,
      'member_count', (select count(*) from group_members x where x.group_id = g.id and x.status = 'active'),
      'pending_requests', case when m.is_organizer then
        (select count(*) from group_members x where x.group_id = g.id and x.status = 'pending') end
    ) || public._group_totals(g.id) as j
    from groups g join group_members m on m.id = g.holder_member_id
    where m.user_id = u and m.status = 'active' and g.status in ('draft', 'active')
  ) s;

  select coalesce(jsonb_agg(jsonb_build_object(
           'group_id', g.id, 'name', g.name, 'member_id', m.id, 'requested_at', m.joined_at)
         order by m.joined_at desc), '[]'::jsonb)
  into v_pending
  from group_members m join groups g on g.id = m.group_id
  where m.user_id = u and m.status = 'pending' and g.status in ('draft', 'active');

  select coalesce(jsonb_agg(public._obligation_json(o.id)
           || jsonb_build_object('group_id', g.id, 'group_name', g.name)
         order by c.due_date, g.name), '[]'::jsonb)
  into v_to_pay
  from obligations o
  join cycles c on c.id = o.cycle_id
  join group_members m on m.id = o.member_id
  join groups g on g.id = o.group_id
  where m.user_id = u and m.status = 'active' and g.status = 'active' and o.status = 'open'
    and public._obligation_state(o.status, o.id, c.due_date) in ('due', 'overdue');

  -- claims where I am the receiver. The receiver sees the payer's real name: they must match it
  -- against their bank statement.
  select coalesce(jsonb_agg(jsonb_build_object(
           'transaction_id', t.id, 'group_id', g.id, 'group_name', g.name,
           'type', t.type, 'amount_kobo', t.amount_kobo,
           'reference_code', t.reference_code, 'narration_ref', t.narration_ref,
           'payer_name', case
             when t.type in ('payout', 'withdrawal') then
               (select p.full_name from group_members h join profiles p on p.id = h.user_id
                where h.id = g.holder_member_id)
             else coalesce((select p.full_name from group_members pm join profiles p on p.id = pm.user_id
                            where pm.id = t.payer_member_id),
                           t.payer_display_name, pc.name) end,
           'is_anonymous', t.is_anonymous,
           'is_guest', t.type = 'contribution' and t.payer_member_id is null,
           'note', t.note,
           'has_attachment', exists (select 1 from attachments at where at.transaction_id = t.id),
           'claimed_at', t.claimed_at)
         order by t.claimed_at), '[]'::jsonb)
  into v_to_confirm
  from transactions t
  join group_members rm on rm.id = t.recipient_member_id
  join groups g on g.id = t.group_id
  left join contributors pc on pc.id = t.payer_contributor_id
  where rm.user_id = u and t.status = 'claimed';

  select coalesce(jsonb_agg(jsonb_build_object(
           'dispute_id', d.id, 'transaction_id', t.id, 'group_id', g.id, 'group_name', g.name,
           'type', t.type, 'amount_kobo', t.amount_kobo, 'reference_code', t.reference_code,
           'status_before', d.status_before, 'reason', d.reason,
           'raised_by_name', p.full_name, 'raised_by_me', d.raised_by = u,
           'can_resolve', public.is_group_organizer(g.id),
           'created_at', d.created_at)
         order by d.created_at), '[]'::jsonb)
  into v_disputes
  from disputes d
  join transactions t on t.id = d.transaction_id
  join groups g on g.id = t.group_id
  join profiles p on p.id = d.raised_by
  left join group_members rm on rm.id = t.recipient_member_id
  left join contributors pc on pc.id = t.payer_contributor_id
  where d.status = 'open'
    and (d.raised_by = u or t.created_by = u or pc.user_id = u or rm.user_id = u
         or public.can_manage_group(g.id));

  select jsonb_build_object(
    'held_kobo', coalesce((select sum((x ->> 'held_kobo')::bigint) from jsonb_array_elements(v_holding) x), 0),
    'awaiting_kobo', coalesce((select sum((x ->> 'awaiting_kobo')::bigint) from jsonb_array_elements(v_holding) x), 0),
    'paid_kobo', coalesce((select sum((x ->> 'paid_kobo')::bigint) from jsonb_array_elements(v_saving) x), 0),
    'savings_balance_kobo', coalesce((select sum((x ->> 'balance_kobo')::bigint) from jsonb_array_elements(v_saving) x
                                      where x ->> 'payout_mode' = 'individual'), 0),
    'owed_kobo', coalesce((select sum((x ->> 'amount_kobo')::bigint) from jsonb_array_elements(v_to_pay) x), 0),
    'to_pay_count', jsonb_array_length(v_to_pay),
    'to_confirm_count', jsonb_array_length(v_to_confirm),
    'to_confirm_kobo', coalesce((select sum((x ->> 'amount_kobo')::bigint) from jsonb_array_elements(v_to_confirm) x), 0),
    'open_dispute_count', jsonb_array_length(v_disputes))
  into v_totals;

  return jsonb_build_object(
    'saving', v_saving,
    'holding', v_holding,
    'pending_groups', v_pending,
    'to_pay', v_to_pay,
    'to_confirm', v_to_confirm,
    'open_disputes', v_disputes,
    'totals', v_totals,
    'unread_notifications', (select count(*) from notifications where user_id = u and read_at is null));
end $$;
