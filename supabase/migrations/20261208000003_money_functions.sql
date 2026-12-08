-- AjoPay: money. Claims, confirmations, the double-entry ledger, payouts, expenses,
-- reversals, disputes and guest one-time contributions.
--
-- Lifecycle: claimed -> confirmed (ledger written) | rejected | disputed -> confirmed | rejected
-- Only the person who RECEIVED the money confirms it (the recipient member on the transaction).
-- A holder paying into their own group cannot confirm themselves: it is stored as self_recorded.

-- ---------------------------------------------------------------------------
-- Ledger posting
-- ---------------------------------------------------------------------------

-- Writes the balanced entries for a confirmed transaction. p_sign = -1 writes the reversal.
--   peer-to-peer circle: payer's position +X, recipient's position -X
--   holder groups:
--     contribution  external -X  ->  pool +X  (individual savings: payer's balance +X)
--     payout        pool -X      ->  external +X
--     withdrawal    member balance -X -> external +X
--     expense       pool -X      ->  expenses +X
create function public._post_ledger(p_tx uuid, p_sign int default 1) returns void
language plpgsql security definer set search_path = public as $$
declare
  t transactions;
  g groups;
  v_from uuid;
  v_to uuid;
  v_amt bigint;
  v_bad text;
begin
  select * into t from transactions where id = p_tx;
  select * into g from groups where id = t.group_id;
  v_amt := t.amount_kobo * p_sign;

  if g.receiver_mode = 'direct' then
    if t.type <> 'contribution' or t.payer_member_id is null or t.recipient_member_id is null then
      raise exception 'unsupported_transaction_for_circle';
    end if;
    v_from := public._account(g.id, 'member_balance', t.recipient_member_id);
    v_to := public._account(g.id, 'member_balance', t.payer_member_id);
  else
    case t.type
      when 'contribution' then
        v_from := public._account(g.id, 'external');
        v_to := case when g.payout_mode = 'individual' and t.payer_member_id is not null
                     then public._account(g.id, 'member_balance', t.payer_member_id)
                     else public._account(g.id, 'pool') end;
      when 'payout' then
        v_from := public._account(g.id, 'pool');
        v_to := public._account(g.id, 'external');
      when 'withdrawal' then
        v_from := public._account(g.id, 'member_balance', t.recipient_member_id);
        v_to := public._account(g.id, 'external');
      when 'expense' then
        v_from := public._account(g.id, 'pool');
        v_to := public._account(g.id, 'expenses');
      else
        raise exception 'unsupported_transaction_type';
    end case;
  end if;

  insert into ledger_entries (transaction_id, ledger_account_id, amount_kobo)
  values (t.id, v_from, -v_amt), (t.id, v_to, v_amt);

  -- money a holder records as paid out can never exceed what is recorded as held
  if g.receiver_mode = 'holder' and p_sign = 1 then
    select a.kind::text into v_bad
    from ledger_accounts a
    where a.id = v_from and a.kind in ('pool', 'member_balance')
      and (select coalesce(sum(amount_kobo), 0) from ledger_entries where ledger_account_id = a.id) < 0;
    if v_bad is not null then raise exception 'insufficient_recorded_balance'; end if;
  end if;
end $$;

-- Marks an obligation paid once confirmed money covers it (and re-opens it after a reversal).
create function public._settle_obligation(p_obligation uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_paid bigint;
begin
  if p_obligation is null then return; end if;
  select coalesce(sum(amount_kobo), 0) into v_paid
  from transactions where obligation_id = p_obligation and status = 'confirmed';
  update obligations
     set status = case when v_paid >= amount_kobo then 'paid' else 'open' end::obligation_status
   where id = p_obligation and status <> 'waived';
end $$;

-- Links an uploaded receipt (already in the private 'receipts' bucket) to a transaction.
-- Path must be <group_id>/<uploader>/<file>, uploader = user id or 'guest'.
create function public._attach(p_tx uuid, p_group uuid, p_path text, p_uploader text, p_by uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  parts text[] := string_to_array(p_path, '/');
  meta jsonb;
begin
  if array_length(parts, 1) <> 3 or parts[1] <> p_group::text or parts[2] <> p_uploader then
    raise exception 'attachment_path_invalid';
  end if;
  select metadata into meta from storage.objects where bucket_id = 'receipts' and name = p_path;
  if not found then raise exception 'attachment_not_found'; end if;
  insert into attachments (transaction_id, storage_key, mime_type, size_bytes, uploaded_by)
  values (p_tx, p_path, coalesce(meta ->> 'mimetype', 'application/octet-stream'),
          coalesce((meta ->> 'size')::int, 1), p_by);
end $$;

-- Amount rules shared by members and guests.
create function public._check_amount(g public.groups, p_amount bigint, p_required bigint) returns void
language plpgsql stable as $$
begin
  if p_amount is null or p_amount <= 0 then raise exception 'amount_must_be_positive'; end if;
  if p_amount > public._max_amount() then raise exception 'amount_too_large'; end if;
  if g.amount_mode = 'fixed' and p_amount <> p_required then raise exception 'amount_must_match'; end if;
  if g.amount_mode = 'minimum' and p_amount < p_required then raise exception 'amount_below_minimum'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- Paying in
-- ---------------------------------------------------------------------------

-- Where to send money and which code to put in the narration.
create function public.get_payment_details(p_group_id uuid, p_obligation_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  u uuid := public._uid();
  m group_members;
  g groups;
  o obligations;
  b bank_accounts;
  v_changed timestamptz;
  v_payee group_members;
begin
  select * into m from group_members where group_id = p_group_id and user_id = u and status = 'active';
  if not found then raise exception 'not_a_member'; end if;
  select * into g from groups where id = p_group_id;

  if p_obligation_id is not null then
    select * into o from obligations where id = p_obligation_id and member_id = m.id;
    if not found then raise exception 'obligation_not_found'; end if;
  elsif g.receiver_mode = 'direct' or g.payout_mode = 'rotating' then
    raise exception 'obligation_required';
  end if;

  if g.receiver_mode = 'direct' then
    select * into v_payee from group_members where id = o.payee_member_id;
    select * into b from bank_accounts where id = v_payee.bank_account_id;
    v_changed := v_payee.bank_changed_at;
  else
    select * into b from bank_accounts where id = g.holder_bank_account_id;
    v_changed := g.holder_bank_changed_at;
  end if;

  return jsonb_build_object(
    'group_id', g.id,
    'obligation_id', o.id,
    'amount_mode', g.amount_mode,
    'amount_kobo', coalesce(o.amount_kobo, case when g.amount_mode <> 'open' then g.amount_kobo end),
    'narration_ref', coalesce(o.reference_code, m.pay_reference),
    'self_payment', g.receiver_mode = 'holder' and g.holder_member_id = m.id,
    'bank_name', b.bank_name,
    'account_number', b.account_number,
    'account_name', b.account_name,
    'bank_changed_at', v_changed,
    'bank_changed_recently', coalesce(v_changed > now() - interval '7 days', false));
end $$;

-- "I've sent it". The receiver then confirms or rejects.
create function public.claim_payment(
  p_group_id uuid,
  p_amount_kobo bigint,
  p_obligation_id uuid default null,
  p_note text default null,
  p_attachment_path text default null,
  p_is_anonymous boolean default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  m group_members;
  g groups;
  o obligations;
  v_recipient uuid;
  v_self boolean;
  v_tx transactions;
begin
  select * into m from group_members where group_id = p_group_id and user_id = u and status = 'active';
  if not found then raise exception 'not_a_member'; end if;
  if not m.contributes then raise exception 'not_a_contributor'; end if;
  select * into g from groups where id = p_group_id for update;
  if g.status <> 'active' then raise exception 'group_not_active'; end if;

  if p_obligation_id is not null then
    select * into o from obligations where id = p_obligation_id and member_id = m.id for update;
    if not found then raise exception 'obligation_not_found'; end if;
    if o.status <> 'open' then raise exception 'obligation_not_open'; end if;
    if exists (select 1 from transactions where obligation_id = o.id and status in ('claimed', 'disputed')) then
      raise exception 'already_claimed';
    end if;
    perform public._check_amount(g, p_amount_kobo, o.amount_kobo);
  else
    if g.receiver_mode = 'direct' or g.payout_mode = 'rotating' then raise exception 'obligation_required'; end if;
    perform public._check_amount(g, p_amount_kobo, g.amount_kobo);
  end if;

  v_recipient := case when g.receiver_mode = 'direct' then o.payee_member_id else g.holder_member_id end;
  v_self := g.receiver_mode = 'holder' and v_recipient = m.id;

  insert into transactions (group_id, type, obligation_id, payer_contributor_id, payer_member_id,
                            recipient_member_id, amount_kobo, status, reference_code, narration_ref,
                            is_anonymous, self_recorded, note, created_by, confirmed_at, confirmed_by)
  values (g.id, 'contribution', o.id, public.my_contributor_id(), m.id, v_recipient, p_amount_kobo,
          case when v_self then 'confirmed' else 'claimed' end::txn_status,
          public._new_ref('TX', 8), coalesce(o.reference_code, m.pay_reference),
          coalesce(p_is_anonymous, m.show_anonymous), v_self, p_note, u,
          case when v_self then now() end, case when v_self then u end)
  returning * into v_tx;

  if p_attachment_path is not null then
    perform public._attach(v_tx.id, g.id, p_attachment_path, u::text, u);
  end if;

  if v_self then
    perform public._post_ledger(v_tx.id);
    perform public._settle_obligation(o.id);
  else
    perform public._notify((select user_id from group_members where id = v_recipient), 'payment.claimed',
      jsonb_build_object('group_id', g.id, 'transaction_id', v_tx.id, 'amount_kobo', p_amount_kobo));
  end if;

  return jsonb_build_object('transaction_id', v_tx.id, 'reference_code', v_tx.reference_code,
                            'status', v_tx.status, 'self_recorded', v_self);
end $$;

-- "Received". Only the receiver can confirm; this is when the ledger is written.
create function public.confirm_transaction(p_transaction_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  t transactions;
begin
  select * into t from transactions where id = p_transaction_id for update;
  if not found then raise exception 'transaction_not_found'; end if;
  if t.status <> 'claimed' then raise exception 'not_awaiting_confirmation'; end if;
  if not public.is_my_member(t.recipient_member_id) then raise exception 'not_the_receiver'; end if;

  update transactions set status = 'confirmed', confirmed_at = now(), confirmed_by = u where id = t.id;
  perform public._post_ledger(t.id);
  perform public._settle_obligation(t.obligation_id);

  perform public._notify(p.user_id, 'payment.confirmed',
    jsonb_build_object('group_id', t.group_id, 'transaction_id', t.id, 'amount_kobo', t.amount_kobo))
  from (select c.user_id from contributors c where c.id = t.payer_contributor_id
        union select t.created_by) p
  where p.user_id is not null and p.user_id <> u;

  return jsonb_build_object('transaction_id', t.id, 'status', 'confirmed');
end $$;

-- "Money never arrived". Drops the claim out of Awaiting confirmation.
create function public.reject_transaction(p_transaction_id uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  t transactions;
begin
  if p_reason is null or length(trim(p_reason)) < 3 then raise exception 'reason_required'; end if;
  select * into t from transactions where id = p_transaction_id for update;
  if not found then raise exception 'transaction_not_found'; end if;
  if t.status <> 'claimed' then raise exception 'not_awaiting_confirmation'; end if;
  if not public.is_my_member(t.recipient_member_id) then raise exception 'not_the_receiver'; end if;

  update transactions set status = 'rejected', rejected_reason = trim(p_reason) where id = t.id;

  perform public._notify(p.user_id, 'payment.rejected',
    jsonb_build_object('group_id', t.group_id, 'transaction_id', t.id, 'reason', trim(p_reason)))
  from (select c.user_id from contributors c where c.id = t.payer_contributor_id
        union select t.created_by) p
  where p.user_id is not null and p.user_id <> u;

  return jsonb_build_object('transaction_id', t.id, 'status', 'rejected');
end $$;

-- ---------------------------------------------------------------------------
-- Paying out (holder groups)
-- ---------------------------------------------------------------------------

-- Holder records money sent to a member: a rotating payout or an individual withdrawal.
-- The member confirms they received it (unless the holder is paying themselves).
create function public.record_payout(
  p_group_id uuid,
  p_recipient_member_id uuid,
  p_amount_kobo bigint,
  p_cycle_id uuid default null,
  p_note text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  g groups;
  r group_members;
  v_type txn_type;
  v_available bigint;
  v_self boolean;
  v_tx transactions;
begin
  select * into g from groups where id = p_group_id for update;
  if not found or g.receiver_mode <> 'holder' then raise exception 'not_a_holder_group'; end if;
  if not public.is_my_member(g.holder_member_id) then raise exception 'not_the_holder'; end if;
  if g.status <> 'active' then raise exception 'group_not_active'; end if;
  if g.payout_mode = 'project' then raise exception 'use_record_expense'; end if;
  if p_amount_kobo is null or p_amount_kobo <= 0 then raise exception 'amount_must_be_positive'; end if;

  select * into r from group_members where id = p_recipient_member_id and group_id = g.id and status = 'active';
  if not found then raise exception 'recipient_not_a_member'; end if;
  if p_cycle_id is not null and not exists (
      select 1 from cycles where id = p_cycle_id and group_id = g.id and recipient_member_id = r.id) then
    raise exception 'recipient_not_due_this_cycle';
  end if;

  v_type := case when g.payout_mode = 'rotating' then 'payout' else 'withdrawal' end;
  select coalesce(sum(e.amount_kobo), 0) into v_available
  from ledger_entries e
  where e.ledger_account_id = case when v_type = 'payout' then public._account(g.id, 'pool')
                                   else public._account(g.id, 'member_balance', r.id) end;
  if p_amount_kobo > v_available then raise exception 'insufficient_recorded_balance'; end if;

  v_self := r.id = g.holder_member_id;
  insert into transactions (group_id, type, recipient_member_id, amount_kobo, status, reference_code,
                            self_recorded, note, created_by, confirmed_at, confirmed_by)
  values (g.id, v_type, r.id, p_amount_kobo,
          case when v_self then 'confirmed' else 'claimed' end::txn_status,
          public._new_ref('TX', 8), v_self, p_note, u,
          case when v_self then now() end, case when v_self then u end)
  returning * into v_tx;

  if v_self then
    perform public._post_ledger(v_tx.id);
  else
    perform public._notify(r.user_id, 'payout.sent',
      jsonb_build_object('group_id', g.id, 'transaction_id', v_tx.id, 'amount_kobo', p_amount_kobo));
  end if;
  return jsonb_build_object('transaction_id', v_tx.id, 'reference_code', v_tx.reference_code, 'status', v_tx.status);
end $$;

-- Project spending. Needs a receipt; recorded straight away because no one else can confirm it.
create function public.record_expense(
  p_group_id uuid, p_amount_kobo bigint, p_description text, p_attachment_path text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  g groups;
  v_tx transactions;
begin
  select * into g from groups where id = p_group_id for update;
  if not found or g.payout_mode <> 'project' then raise exception 'not_a_project_group'; end if;
  if not public.is_my_member(g.holder_member_id) then raise exception 'not_the_holder'; end if;
  if g.status <> 'active' then raise exception 'group_not_active'; end if;
  if p_description is null or length(trim(p_description)) < 3 then raise exception 'description_required'; end if;
  if p_attachment_path is null then raise exception 'receipt_required'; end if;
  if p_amount_kobo is null or p_amount_kobo <= 0 then raise exception 'amount_must_be_positive'; end if;

  insert into transactions (group_id, type, recipient_member_id, amount_kobo, status, reference_code,
                            note, created_by, confirmed_at, confirmed_by)
  values (g.id, 'expense', g.holder_member_id, p_amount_kobo, 'confirmed', public._new_ref('TX', 8),
          trim(p_description), u, now(), u)
  returning * into v_tx;

  perform public._attach(v_tx.id, g.id, p_attachment_path, u::text, u);
  perform public._post_ledger(v_tx.id);
  perform public._notify_group(g.id, 'expense.recorded',
    jsonb_build_object('transaction_id', v_tx.id, 'amount_kobo', p_amount_kobo, 'description', trim(p_description)), u);
  return jsonb_build_object('transaction_id', v_tx.id, 'reference_code', v_tx.reference_code, 'status', 'confirmed');
end $$;

-- Organizer undoes a confirmed transaction. Writes reversing entries; nothing is edited.
create function public.reverse_transaction(p_transaction_id uuid, p_reason text) returns void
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

  perform public._post_ledger(t.id, -1);
  update transactions set status = 'reversed', rejected_reason = trim(p_reason) where id = t.id;
  perform public._settle_obligation(t.obligation_id);
  perform public._log(t.group_id, 'transaction.reversed', jsonb_build_object('transaction_id', t.id),
                      jsonb_build_object('reason', trim(p_reason)));
  perform public._notify_group(t.group_id, 'transaction.reversed',
    jsonb_build_object('transaction_id', t.id, 'reason', trim(p_reason)), u);
end $$;

-- ---------------------------------------------------------------------------
-- Disputes
-- ---------------------------------------------------------------------------
create function public.raise_dispute(p_transaction_id uuid, p_reason text) returns uuid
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

  perform public._notify_managers(t.group_id, 'dispute.opened',
    jsonb_build_object('dispute_id', d, 'transaction_id', t.id), u);
  return d;
end $$;

-- Organizer decides: the money arrived (confirmed) or it did not (rejected).
create function public.resolve_dispute(
  p_dispute_id uuid, p_outcome public.txn_status, p_resolution text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._uid();
  d disputes;
  t transactions;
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
      perform public._post_ledger(t.id, -1);
    end if;
    update transactions set status = 'rejected', rejected_reason = trim(p_resolution) where id = t.id;
  end if;
  perform public._settle_obligation(t.obligation_id);

  update disputes set status = 'resolved', resolution = trim(p_resolution), resolved_by = u, resolved_at = now()
  where id = d.id;
  perform public._log(t.group_id, 'dispute.resolved', jsonb_build_object('dispute_id', d.id),
                      jsonb_build_object('outcome', p_outcome, 'resolution', trim(p_resolution)));

  perform public._notify(p.user_id, 'dispute.resolved',
    jsonb_build_object('group_id', t.group_id, 'dispute_id', d.id, 'outcome', p_outcome))
  from (select d.raised_by as user_id
        union select c.user_id from contributors c where c.id = t.payer_contributor_id
        union select m.user_id from group_members m where m.id = t.recipient_member_id) p
  where p.user_id is not null and p.user_id <> u;
end $$;

-- ---------------------------------------------------------------------------
-- Guests (called only by the guest-contribute edge function, with the service role)
-- ---------------------------------------------------------------------------
create function public.guest_contribute(
  p_code text,
  p_name text,
  p_phone text,
  p_amount_kobo bigint,
  p_attachment_path text,
  p_note text default null,
  p_is_anonymous boolean default false
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  ic invite_codes;
  g groups;
  v_phone text := public._normalize_phone(p_phone);
  v_name text := trim(coalesce(p_name, ''));
  v_contributor uuid;
  v_tx transactions;
begin
  if length(v_name) < 2 or length(v_name) > 120 then raise exception 'name_required'; end if;
  if v_phone is null then raise exception 'phone_required'; end if;
  if p_attachment_path is null then raise exception 'receipt_required'; end if;

  select * into ic from invite_codes where code = public._normalize_code(p_code) for update;
  if not found or ic.link_type <> 'contribute' then raise exception 'invalid_code'; end if;
  if ic.revoked_at is not null or (ic.expires_at is not null and ic.expires_at <= now()) then
    raise exception 'code_expired';
  end if;
  if ic.max_uses is not null and ic.use_count >= ic.max_uses then raise exception 'code_used_up'; end if;
  select * into g from groups where id = ic.group_id;
  if g.status <> 'active' or g.receiver_mode <> 'holder' then raise exception 'group_not_active'; end if;
  perform public._check_amount(g, p_amount_kobo, g.amount_kobo);

  -- at most 5 guest claims per phone per hour
  if (select count(*) from transactions t join contributors c on c.id = t.payer_contributor_id
      where c.phone = v_phone and t.created_by is null and t.claimed_at > now() - interval '1 hour') >= 5 then
    raise exception 'too_many_requests';
  end if;

  select id into v_contributor from contributors where phone = v_phone;
  if v_contributor is null then
    insert into contributors (name, phone) values (v_name, v_phone) returning id into v_contributor;
  end if;

  insert into transactions (group_id, type, payer_contributor_id, payer_display_name, recipient_member_id,
                            amount_kobo, status, reference_code, receipt_token, is_anonymous, note)
  values (g.id, 'contribution', v_contributor, v_name, g.holder_member_id, p_amount_kobo, 'claimed',
          public._new_ref('TX', 8), public._new_token(), coalesce(p_is_anonymous, false), p_note)
  returning * into v_tx;

  perform public._attach(v_tx.id, g.id, p_attachment_path, 'guest', null);
  update invite_codes set use_count = use_count + 1 where id = ic.id;

  perform public._notify((select user_id from group_members where id = g.holder_member_id), 'payment.claimed',
    jsonb_build_object('group_id', g.id, 'transaction_id', v_tx.id, 'amount_kobo', p_amount_kobo, 'guest', true));

  return jsonb_build_object('transaction_id', v_tx.id, 'reference_code', v_tx.reference_code,
                            'receipt_token', v_tx.receipt_token, 'group_name', g.name, 'status', 'claimed');
end $$;

-- The guest's private status page. The token is a 128-bit secret, so anonymous callers are fine.
create function public.get_guest_receipt(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'reference_code', t.reference_code,
    'group_name', g.name,
    'payer_name', t.payer_display_name,
    'amount_kobo', t.amount_kobo,
    'status', t.status,
    'claimed_at', t.claimed_at,
    'confirmed_at', t.confirmed_at,
    'rejected_reason', case when t.status = 'rejected' then t.rejected_reason end)
  from transactions t join groups g on g.id = t.group_id
  where t.receipt_token = p_token and length(p_token) = 64
$$;
