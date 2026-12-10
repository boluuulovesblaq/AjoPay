-- Flow tests: every money flow end to end, with exact balances checked at each step.
-- Run on a FRESH database after local_shim.sql and the migrations (independent of smoke.sql):
--   psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/flows.sql
-- Every check is an assert or an expected error code; the first failure stops the run.
-- 'ok:' notices are passes.

\set ON_ERROR_STOP 1
set client_min_messages = notice;

insert into auth.users (id, email, raw_user_meta_data) values
 ('b0000000-0000-4000-8000-000000000001', 'ada@flow.test',    '{"full_name":"Ada Obi"}'),
 ('b0000000-0000-4000-8000-000000000002', 'bayo@flow.test',   '{"full_name":"Bayo Ade"}'),
 ('b0000000-0000-4000-8000-000000000003', 'chika@flow.test',  '{"full_name":"Chika Nwosu"}'),
 ('b0000000-0000-4000-8000-000000000004', 'dayo@flow.test',   '{"full_name":"Dayo Lawal"}'),
 ('b0000000-0000-4000-8000-000000000005', 'efe@flow.test',    '{"full_name":"Efe Okoro"}'),
 ('b0000000-0000-4000-8000-000000000006', 'funmi@flow.test',  '{"full_name":"Funmi Bello"}'),
 ('b0000000-0000-4000-8000-000000000007', 'gbenga@flow.test', '{"full_name":"Gbenga Ojo"}');

-- ---------------------------------------------------------------------------
-- Helpers (session-only)
-- ---------------------------------------------------------------------------
create function pg_temp.act(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u)::text, false)
$$;
create function pg_temp.mid(g uuid, u uuid) returns uuid language sql as $$
  select id from public.group_members where group_id = g and user_id = u
$$;
create function pg_temp.ob(g uuid, n int, u uuid) returns uuid language sql as $$
  select o.id from public.obligations o join public.cycles c on c.id = o.cycle_id
  where c.group_id = g and c.number = n and o.member_id = pg_temp.mid(g, u)
$$;
create function pg_temp.bal(g uuid, u uuid) returns bigint language sql as $$
  select coalesce(sum(e.amount_kobo), 0) from public.ledger_entries e
  join public.ledger_accounts a on a.id = e.ledger_account_id
  where a.kind = 'member_balance' and a.member_id = pg_temp.mid(g, u)
$$;
create function pg_temp.total(g uuid, k text) returns bigint language sql as $$
  select (public._group_totals(g) ->> k)::bigint
$$;
-- run SQL and require it to fail with exactly this error message
create function pg_temp.expect_error(p_sql text, p_code text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'SHOULD HAVE FAILED with %: %', p_code, p_sql;
exception when others then
  if sqlerrm like 'SHOULD HAVE FAILED%' then raise; end if;
  if sqlerrm <> p_code then
    raise exception 'expected error % but got "%" from: %', p_code, sqlerrm, p_sql;
  end if;
end $$;
-- a stored file as the Storage API would record it (used for guests and expenses)
create function pg_temp.file(p_name text) returns text language sql as $$
  insert into storage.objects (bucket_id, name, metadata)
  values ('receipts', p_name, '{"mimetype":"image/jpeg","size":40960}')
  returning name
$$;

-- bank accounts for everyone
do $$
declare u uuid;
begin
  for u in select id from auth.users where email like '%@flow.test' loop
    perform pg_temp.act(u);
    perform add_bank_account('058', 'GTBank', '01' || right(replace(u::text, '-', ''), 8), 'TEST ACCOUNT');
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- A. Peer-to-peer circle, run to the end
-- Ada (organizer), Bayo, Chika; 10,000 weekly; order Ada, Bayo, Chika.
-- ---------------------------------------------------------------------------
create temp table ctx (k text primary key, v text);
grant all on ctx to authenticated;

do $$
declare
  ada   constant uuid := 'b0000000-0000-4000-8000-000000000001';
  bayo  constant uuid := 'b0000000-0000-4000-8000-000000000002';
  chika constant uuid := 'b0000000-0000-4000-8000-000000000003';
  amt   constant bigint := 1000000;
  g uuid; code text; tx uuid; pd jsonb;
begin
  perform pg_temp.act(ada);
  g := create_group(p_name => 'Flow Circle', p_template => 'ajo_p2p', p_amount_mode => 'fixed',
                    p_frequency => 'weekly', p_amount_kobo => amt,
                    p_bank_account_id => (select id from bank_accounts where user_id = ada));
  insert into ctx values ('p2p', g);
  code := (get_invite_code(g, 'join')).code;
  perform pg_temp.act(bayo);  perform join_with_code(code, (select id from bank_accounts where user_id = bayo));
  perform pg_temp.act(chika); perform join_with_code(code, (select id from bank_accounts where user_id = chika));
  perform pg_temp.act(ada);
  perform set_payout_positions(g, array[pg_temp.mid(g, ada), pg_temp.mid(g, bayo), pg_temp.mid(g, chika)]);
  perform start_group(g);

  assert (select count(*) from cycles where group_id = g) = 3, 'three cycles';
  assert (select count(*) from obligations where group_id = g) = 6, 'two payers per cycle';
  assert not exists (select 1 from obligations o join cycles c on c.id = o.cycle_id
                     where c.group_id = g and o.member_id = c.recipient_member_id), 'nobody pays themselves';
  assert not exists (select 1 from obligations o join cycles c on c.id = o.cycle_id
                     where c.group_id = g and o.payee_member_id is distinct from c.recipient_member_id),
         'each obligation is payable to that cycle''s recipient';

  -- Bayo is told to pay Ada's account for cycle 1
  perform pg_temp.act(bayo);
  pd := get_payment_details(g, pg_temp.ob(g, 1, bayo));
  assert pd ->> 'account_number' = (select account_number from bank_accounts where user_id = ada), 'pays the recipient';
  perform pg_temp.expect_error(format('select claim_payment(%L, %s)', g, amt), 'obligation_required');
  perform pg_temp.expect_error(format('select record_payout(%L, %L, %s)', g, pg_temp.mid(g, bayo), amt), 'not_a_holder_group');
  raise notice 'ok: p2p circle set up, payee is the cycle recipient';
end $$;

-- cycle 2 (Bayo receives): Chika pays Bayo with a screenshot. Bayo is neither organizer nor holder,
-- so he can see it only through the attachments policy.
do $$
declare
  ada   constant uuid := 'b0000000-0000-4000-8000-000000000001';
  bayo  constant uuid := 'b0000000-0000-4000-8000-000000000002';
  chika constant uuid := 'b0000000-0000-4000-8000-000000000003';
  efe   constant uuid := 'b0000000-0000-4000-8000-000000000005';
  g uuid := (select v::uuid from ctx where k = 'p2p');
  ob2 uuid := pg_temp.ob(g, 2, chika);
  path text := g || '/' || chika || '/c2.png';
  tx uuid;
begin
  perform pg_temp.act(chika);
  execute 'set role authenticated';
  insert into storage.objects (bucket_id, name, owner, metadata)
  values ('receipts', path, chika, '{"mimetype":"image/png","size":20480}');
  tx := (claim_payment(g, 1000000, ob2, 'week 2', path) ->> 'transaction_id')::uuid;
  execute 'reset role';
  insert into ctx values ('p2p_tx_c2', tx);

  perform set_config('request.jwt.claims', json_build_object('sub', bayo)::text, false);
  execute 'set role authenticated';
  assert (select count(*) from storage.objects where name = path) = 1, 'payee sees the payer''s screenshot';
  assert (select count(*) from attachments) = 1, 'payee sees the attachment row';
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', efe)::text, false);
  execute 'set role authenticated';
  assert (select count(*) from storage.objects where name = path) = 0, 'outsider does not';
  execute 'reset role';

  -- only the payee confirms, not the organizer
  perform pg_temp.act(ada);
  perform pg_temp.expect_error(format('select confirm_transaction(%L)', tx), 'not_the_receiver');
  perform pg_temp.act(bayo);
  perform confirm_transaction(tx);
  assert pg_temp.bal(g, chika) = 1000000 and pg_temp.bal(g, bayo) = -1000000, 'positions after one payment';
  raise notice 'ok: p2p payee sees screenshot, only payee confirms';
end $$;

-- every remaining payment, then everyone's position must be back to zero
do $$
declare
  ada   constant uuid := 'b0000000-0000-4000-8000-000000000001';
  bayo  constant uuid := 'b0000000-0000-4000-8000-000000000002';
  chika constant uuid := 'b0000000-0000-4000-8000-000000000003';
  g uuid := (select v::uuid from ctx where k = 'p2p');
  pay record;
  tx uuid;
  o jsonb;
begin
  for pay in select * from (values (1, bayo, ada), (1, chika, ada), (2, ada, bayo), (3, ada, chika), (3, bayo, chika))
                           as x(cycle, payer, payee) loop
    perform pg_temp.act(pay.payer);
    tx := (claim_payment(g, 1000000, pg_temp.ob(g, pay.cycle, pay.payer)) ->> 'transaction_id')::uuid;
    perform pg_temp.act(pay.payee);
    perform confirm_transaction(tx);
  end loop;

  assert pg_temp.bal(g, ada) = 0 and pg_temp.bal(g, bayo) = 0 and pg_temp.bal(g, chika) = 0,
         'a completed circle nets to zero for everyone';
  assert not exists (select 1 from obligations where group_id = g and status <> 'paid'), 'all obligations paid';

  perform pg_temp.act(bayo);
  o := get_group_overview(g);
  assert (select bool_and(c ->> 'payout_state' = 'received') from jsonb_array_elements(o -> 'cycles') c),
         'every cycle shows received';
  assert (o -> 'me' ->> 'received_kobo')::bigint = 2000000, 'Bayo received 20,000';
  assert (o -> 'me' ->> 'paid_kobo')::bigint = 2000000, 'Bayo paid 20,000';
  assert o -> 'totals' = 'null'::jsonb, 'no Held totals in a p2p circle';
  raise notice 'ok: p2p circle completes and nets to zero';
end $$;

-- ---------------------------------------------------------------------------
-- B. Group savings: deposits, a reversal that re-opens an obligation, a withdrawal
-- Dayo holds and organizes; Efe saves. Minimum 2,000 weekly, 4 weeks.
-- ---------------------------------------------------------------------------
do $$
declare
  dayo constant uuid := 'b0000000-0000-4000-8000-000000000004';
  efe  constant uuid := 'b0000000-0000-4000-8000-000000000005';
  g uuid; code text; tx1 uuid; tx2 uuid; w uuid;
begin
  perform pg_temp.act(dayo);
  g := create_group(p_name => 'Flow Savings', p_template => 'group_savings', p_amount_mode => 'minimum',
                    p_frequency => 'weekly', p_amount_kobo => 200000, p_total_cycles => 4,
                    p_bank_account_id => (select id from bank_accounts where user_id = dayo),
                    p_organizer_contributes => false);
  code := (get_invite_code(g, 'join')).code;
  perform pg_temp.act(efe); perform join_with_code(code);
  perform pg_temp.act(dayo); perform start_group(g);
  assert (select count(*) from obligations where group_id = g) = 4, 'only Efe owes (holder does not contribute)';

  perform pg_temp.act(efe);
  perform pg_temp.expect_error(format('select claim_payment(%L, 100000, %L)', g, pg_temp.ob(g, 2, efe)), 'amount_below_minimum');
  tx1 := (claim_payment(g, 500000, pg_temp.ob(g, 1, efe)) ->> 'transaction_id')::uuid;   -- more than the minimum
  tx2 := (claim_payment(g, 200000, pg_temp.ob(g, 2, efe)) ->> 'transaction_id')::uuid;
  perform pg_temp.act(dayo);
  perform confirm_transaction(tx1);
  perform confirm_transaction(tx2);
  assert pg_temp.bal(g, efe) = 700000, 'Efe saved 7,000';
  assert pg_temp.total(g, 'held_kobo') = 700000, 'Held is her balance';
  assert (select status from obligations where id = pg_temp.ob(g, 2, efe)) = 'paid', 'week 2 paid';

  -- organizer reverses week 2: balance drops and the obligation re-opens
  perform pg_temp.act(efe);
  perform pg_temp.expect_error(format('select reverse_transaction(%L, %L)', tx2, 'mistake'), 'not_the_organizer');
  perform pg_temp.act(dayo);
  perform reverse_transaction(tx2, 'Bank says the transfer bounced');
  perform pg_temp.expect_error(format('select reverse_transaction(%L, %L)', tx2, 'again'), 'only_confirmed_can_be_reversed');
  assert (select status from transactions where id = tx2) = 'reversed', 'marked reversed';
  assert (select count(*) from ledger_entries where transaction_id = tx2) = 4, 'original + reversing entries, nothing deleted';
  assert pg_temp.bal(g, efe) = 500000, 'balance back to 5,000';
  assert (select status from obligations where id = pg_temp.ob(g, 2, efe)) = 'open', 'week 2 open again';

  -- withdrawal: never more than her balance; she confirms receipt
  perform pg_temp.expect_error(format('select record_payout(%L, %L, 600000)', g, pg_temp.mid(g, efe)), 'insufficient_recorded_balance');
  perform pg_temp.act(efe);
  perform pg_temp.expect_error(format('select record_payout(%L, %L, 100000)', g, pg_temp.mid(g, efe)), 'not_the_holder');
  perform pg_temp.act(dayo);
  w := (record_payout(g, pg_temp.mid(g, efe), 200000, null, 'Efe asked for 2,000') ->> 'transaction_id')::uuid;
  assert (select type from transactions where id = w) = 'withdrawal', 'individual payout is a withdrawal';
  assert pg_temp.bal(g, efe) = 500000, 'nothing moves until Efe confirms';
  perform pg_temp.expect_error(format('select confirm_transaction(%L)', w), 'not_the_receiver');
  perform pg_temp.act(efe);
  perform confirm_transaction(w);
  assert pg_temp.bal(g, efe) = 300000, 'Efe has 3,000 left';
  assert pg_temp.total(g, 'held_kobo') = 300000, 'Held follows';
  raise notice 'ok: savings deposit, reversal re-opens obligation, withdrawal';
end $$;

-- ---------------------------------------------------------------------------
-- C. Project fund: expenses, guests, disputes
-- Funmi holds and organizes; Gbenga contributes. Open amounts, target 100,000.
-- ---------------------------------------------------------------------------
do $$
declare
  funmi  constant uuid := 'b0000000-0000-4000-8000-000000000006';
  gbenga constant uuid := 'b0000000-0000-4000-8000-000000000007';
  g uuid; code text; tx uuid; receipt text;
begin
  perform pg_temp.act(funmi);
  g := create_group(p_name => 'Flow Project', p_template => 'project_fund', p_amount_mode => 'open',
                    p_frequency => 'once', p_target_kobo => 10000000,
                    p_bank_account_id => (select id from bank_accounts where user_id = funmi));
  insert into ctx values ('proj', g);
  code := (get_invite_code(g, 'join')).code;
  perform pg_temp.act(gbenga); perform join_with_code(code);
  tx := (claim_payment(g, 3000000) ->> 'transaction_id')::uuid;
  perform pg_temp.act(funmi); perform confirm_transaction(tx);
  assert pg_temp.total(g, 'held_kobo') = 3000000, 'Held 30,000';

  -- expenses
  receipt := pg_temp.file(g || '/' || funmi || '/cement.jpg');
  perform pg_temp.expect_error(format('select record_expense(%L, 100000, %L, null)', g, 'Cement'), 'receipt_required');
  perform pg_temp.expect_error(format('select record_expense(%L, 5000000, %L, %L)', g, 'Roofing sheets', receipt), 'insufficient_recorded_balance');
  perform pg_temp.act(gbenga);
  perform pg_temp.expect_error(format('select record_expense(%L, 100000, %L, %L)', g, 'Cement', receipt), 'not_the_holder');
  perform pg_temp.act(funmi);
  perform record_expense(g, 1000000, '20 bags of cement', receipt);
  assert pg_temp.total(g, 'held_kobo') = 2000000, 'Held drops by the expense';
  assert pg_temp.total(g, 'spent_kobo') = 1000000, 'Spent 10,000';

  -- every member sees the expense with its amount and description
  perform pg_temp.act(gbenga);
  assert exists (select 1 from jsonb_array_elements(get_group_overview(g) -> 'activity') a
                 where a ->> 'type' = 'expense' and (a ->> 'amount_kobo')::bigint = 1000000
                   and a ->> 'note' = '20 bags of cement' and (a ->> 'has_attachment')::boolean),
         'expense visible to members with receipt flag';
  raise notice 'ok: project expenses';
end $$;

-- guests: contribute link, receipt page, confirmation, wrong link type, rate limit
do $$
declare
  funmi constant uuid := 'b0000000-0000-4000-8000-000000000006';
  g uuid := (select v::uuid from ctx where k = 'proj');
  ccode text; jcode text; r jsonb; tok text; i int;
begin
  perform pg_temp.act(funmi);
  ccode := (get_invite_code(g, 'contribute')).code;
  jcode := (get_invite_code(g, 'join')).code;

  r := guest_contribute(ccode, 'Kemi Adewale', '0803 555 0101', 250000, pg_temp.file(g || '/guest/k1.jpg'), 'From Kemi');
  tok := r ->> 'receipt_token';
  assert r ->> 'status' = 'claimed' and length(tok) = 64, 'guest gets a claim and a 64-char token';
  assert pg_temp.total(g, 'awaiting_kobo') = 250000, 'guest claim is Awaiting';
  assert (select phone from contributors where name = 'Kemi Adewale') = '+2348035550101', 'phone normalised';

  execute 'set role anon';
  assert get_guest_receipt(tok) ->> 'status' = 'claimed', 'guest sees claimed';
  execute 'reset role';

  perform pg_temp.act(funmi);
  perform confirm_transaction((select id from transactions where receipt_token = tok));
  execute 'set role anon';
  assert get_guest_receipt(tok) ->> 'status' = 'confirmed', 'guest sees confirmed';
  execute 'reset role';
  assert pg_temp.total(g, 'held_kobo') = 2250000, 'Held includes the guest';

  perform pg_temp.expect_error(format('select guest_contribute(%L, %L, %L, 1000, %L)',
    jcode, 'Kemi Adewale', '08035550101', pg_temp.file(g || '/guest/k2.jpg')), 'invalid_code');
  perform pg_temp.expect_error(format('select guest_contribute(%L, %L, %L, 1000, %L)',
    ccode, 'Kemi Adewale', '12345', pg_temp.file(g || '/guest/k3.jpg')), 'invalid_phone');
  perform pg_temp.expect_error(format('select guest_contribute(%L, %L, %L, 1000, %L)',
    ccode, 'Kemi Adewale', '08035550101', g || '/' || funmi || '/cement.jpg'), 'attachment_path_invalid');

  -- at most 5 guest claims per phone per hour
  for i in 1..5 loop
    perform guest_contribute(ccode, 'Spam Bot', '08099990000', 1000, pg_temp.file(g || '/guest/s' || i || '.jpg'));
  end loop;
  perform pg_temp.expect_error(format('select guest_contribute(%L, %L, %L, 1000, %L)',
    ccode, 'Spam Bot', '08099990000', pg_temp.file(g || '/guest/s6.jpg')), 'too_many_requests');
  raise notice 'ok: guest contribution, receipt page, link and rate-limit guards';
end $$;

-- the guest shows up in a member's activity under the name they typed
do $$
declare
  gbenga constant uuid := 'b0000000-0000-4000-8000-000000000007';
  g uuid := (select v::uuid from ctx where k = 'proj');
begin
  perform pg_temp.act(gbenga);
  assert exists (select 1 from jsonb_array_elements(get_group_overview(g) -> 'activity') a
                 where (a ->> 'is_guest')::boolean and a ->> 'payer_name' = 'Kemi Adewale'
                   and (a ->> 'amount_kobo')::bigint = 250000),
         'confirmed guest payment visible at full visibility';
  assert not exists (select 1 from jsonb_array_elements(get_group_overview(g) -> 'activity') a
                     where a ->> 'payer_name' = 'Spam Bot'), 'unconfirmed guest claims stay hidden from members';
  raise notice 'ok: guest payment in member activity';
end $$;

-- disputes: claimed -> rejected, claimed -> confirmed, confirmed -> rejected (reverses the ledger)
do $$
declare
  funmi  constant uuid := 'b0000000-0000-4000-8000-000000000006';
  gbenga constant uuid := 'b0000000-0000-4000-8000-000000000007';
  efe    constant uuid := 'b0000000-0000-4000-8000-000000000005';
  g uuid := (select v::uuid from ctx where k = 'proj');
  held bigint := pg_temp.total(g, 'held_kobo');
  tx uuid; d uuid;
begin
  -- 1. claimed, holder says it never arrived, organizer rules: rejected
  perform pg_temp.act(gbenga);
  tx := (claim_payment(g, 400000) ->> 'transaction_id')::uuid;
  perform pg_temp.act(efe);
  perform pg_temp.expect_error(format('select raise_dispute(%L, %L)', tx, 'not mine'), 'not_a_party');
  perform pg_temp.act(funmi);
  d := raise_dispute(tx, 'Nothing with this reference on my statement');
  assert (select status from transactions where id = tx) = 'disputed', 'transaction disputed';
  assert pg_temp.total(g, 'disputed_count') = 1, 'counted as disputed';
  perform pg_temp.expect_error(format('select confirm_transaction(%L)', tx), 'not_awaiting_confirmation');
  perform pg_temp.act(gbenga);
  perform pg_temp.expect_error(format('select resolve_dispute(%L, %L, %L)', d, 'confirmed', 'I paid'), 'not_the_organizer');
  perform pg_temp.act(funmi);
  perform pg_temp.expect_error(format('select resolve_dispute(%L, %L, %L)', d, 'reversed', 'x'), 'outcome_must_be_confirmed_or_rejected');
  perform resolve_dispute(d, 'rejected', 'Gbenga could not show a debit');
  assert (select status from transactions where id = tx) = 'rejected', 'ends rejected';
  assert (select count(*) from ledger_entries where transaction_id = tx) = 0, 'no ledger entries';
  assert (select status from disputes where id = d) = 'resolved', 'dispute closed';
  assert pg_temp.total(g, 'held_kobo') = held, 'Held unchanged';
  perform pg_temp.expect_error(format('select resolve_dispute(%L, %L, %L)', d, 'confirmed', 'again'), 'dispute_not_open');

  -- 2. claimed, disputed, organizer rules: confirmed -> ledger written once
  perform pg_temp.act(gbenga);
  tx := (claim_payment(g, 300000) ->> 'transaction_id')::uuid;
  d := raise_dispute(tx, 'Funmi has not confirmed after a week');
  perform pg_temp.act(funmi);
  perform resolve_dispute(d, 'confirmed', 'Found it, sent from a different account name');
  assert (select status from transactions where id = tx) = 'confirmed', 'ends confirmed';
  assert (select count(*) from ledger_entries where transaction_id = tx) = 2, 'posted once';
  assert pg_temp.total(g, 'held_kobo') = held + 300000, 'Held +3,000';

  -- 3. confirmed, then disputed, organizer rules: rejected -> ledger reversed
  perform pg_temp.act(gbenga);
  tx := (claim_payment(g, 600000) ->> 'transaction_id')::uuid;
  perform pg_temp.act(funmi);
  perform confirm_transaction(tx);
  assert pg_temp.total(g, 'held_kobo') = held + 900000, 'Held +6,000 more';
  perform pg_temp.act(gbenga);
  d := raise_dispute(tx, 'Confirmed twice by mistake, I only sent one transfer');
  perform pg_temp.act(funmi);
  perform resolve_dispute(d, 'rejected', 'Duplicate confirmation');
  assert (select count(*) from ledger_entries where transaction_id = tx) = 4, 'original and reversing entries';
  assert pg_temp.total(g, 'held_kobo') = held + 300000, 'Held back to where it was';
  assert pg_temp.total(g, 'disputed_count') = 0, 'no open disputes';
  raise notice 'ok: disputes, all three outcomes';
end $$;

-- ---------------------------------------------------------------------------
-- E. Shortfall guards (migration 000007). Gbenga's first 30,000 is found to have bounced after
-- 10,000 was spent; Held is 25,500, so taking 30,000 out leaves the group 4,500 short.
-- ---------------------------------------------------------------------------
do $$
declare
  funmi  constant uuid := 'b0000000-0000-4000-8000-000000000006';
  gbenga constant uuid := 'b0000000-0000-4000-8000-000000000007';
  g uuid := (select v::uuid from ctx where k = 'proj');
  bounced uuid := (select id from transactions where group_id = (select v::uuid from ctx where k = 'proj')
                   and amount_kobo = 3000000);
  d uuid; r jsonb; tx uuid; dash jsonb;
begin
  assert pg_temp.total(g, 'held_kobo') = 2550000 and pg_temp.total(g, 'shortfall_kobo') = 0, 'starting point';

  -- guard 1: no quiet reversal when it would leave the group short
  perform pg_temp.act(funmi);
  perform pg_temp.expect_error(format('select reverse_transaction(%L, %L)', bounced, 'Bounced'), 'shortfall_needs_dispute');
  assert (select status from transactions where id = bounced) = 'confirmed', 'nothing changed';

  -- guard 2 (preview): the organizer can see the amount first; nobody else can
  assert get_reversal_shortfall(bounced) = 450000, 'shortfall would be 4,500';
  perform pg_temp.act(gbenga);
  perform pg_temp.expect_error(format('select get_reversal_shortfall(%L)', bounced), 'not_the_organizer');

  -- guard 1 (continued): the dispute reaches the payer
  perform pg_temp.act(funmi);
  d := raise_dispute(bounced, 'My bank reversed this transfer on Monday');
  assert exists (select 1 from notifications where user_id = gbenga and type = 'dispute.opened'
                 and payload ->> 'dispute_id' = d::text), 'payer told about the dispute';

  -- guard 2: the exact amount must be accepted
  perform pg_temp.expect_error(format('select resolve_dispute(%L, %L, %L)', d, 'rejected', 'Transfer bounced'), 'shortfall_not_accepted');
  perform pg_temp.expect_error(format('select resolve_dispute(%L, %L, %L, 100)', d, 'rejected', 'Transfer bounced'), 'shortfall_not_accepted');
  assert (select status from disputes where id = d) = 'open', 'still open after refusals';
  r := resolve_dispute(d, 'rejected', 'Transfer bounced', 450000);
  assert (r ->> 'shortfall_kobo')::bigint = 450000, 'result reports the shortfall';

  -- guard 5: Held never negative, shortfall shown instead
  assert pg_temp.total(g, 'held_kobo') = 0, 'Held shows 0, not -4,500';
  assert pg_temp.total(g, 'shortfall_kobo') = 450000, 'shortfall 4,500';
  dash := get_my_dashboard();
  assert exists (select 1 from jsonb_array_elements(dash -> 'holding') h
                 where h ->> 'group_id' = g::text and (h ->> 'shortfall_kobo')::bigint = 450000
                   and (h ->> 'held_kobo')::bigint = 0), 'holder''s home screen shows it';

  -- guard 3: every member told, and logged
  assert exists (select 1 from notifications where user_id = gbenga and type = 'group.shortfall'
                 and (payload ->> 'shortfall_kobo')::bigint = 450000), 'members notified';
  assert exists (select 1 from audit_log where group_id = g and action = 'shortfall.created'
                 and (new_value ->> 'shortfall_kobo')::bigint = 450000 and actor_id = funmi), 'audit logged';

  -- guard 4: nothing goes out while short
  perform pg_temp.expect_error(format('select record_expense(%L, 1000, %L, %L)', g, 'Nails',
    pg_temp.file(g || '/' || funmi || '/nails.jpg')), 'insufficient_recorded_balance');

  -- clears itself: new confirmed money first fills the gap
  perform pg_temp.act(gbenga);
  tx := (claim_payment(g, 500000, p_note => 'Paying again') ->> 'transaction_id')::uuid;
  perform pg_temp.act(funmi);
  perform confirm_transaction(tx);
  assert pg_temp.total(g, 'shortfall_kobo') = 0, 'shortfall cleared';
  assert pg_temp.total(g, 'held_kobo') = 50000, 'Held 500 after covering 4,500';

  -- the guard applies to every reversal: taking the new 5,000 back out would leave 4,500 short again
  perform pg_temp.expect_error(format('select reverse_transaction(%L, %L)', tx, 'Changed my mind'), 'shortfall_needs_dispute');
  -- (reversals that leave no shortfall still go straight through: see section B)
  raise notice 'ok: shortfall guards 1-5';
end $$;

-- ---------------------------------------------------------------------------
-- D. Whole-ledger invariants after everything above
-- ---------------------------------------------------------------------------
do $$ begin
  assert not exists (select 1 from ledger_entries group by transaction_id having sum(amount_kobo) <> 0),
         'every transaction balances to zero';
  assert (select coalesce(sum(amount_kobo), 0) from ledger_entries) = 0, 'whole ledger balances';
  assert not exists (select 1 from transactions t where t.status = 'confirmed'
                     and not exists (select 1 from ledger_entries e where e.transaction_id = t.id)),
         'every confirmed transaction is in the ledger';
  assert not exists (select 1 from transactions t where t.status = 'claimed'
                     and exists (select 1 from ledger_entries e where e.transaction_id = t.id)),
         'claimed transactions never touch the ledger';
  -- rejected/reversed after being confirmed keep their entries plus the reversing ones
  assert not exists (select 1 from transactions t join ledger_accounts a on a.group_id = t.group_id
                     where t.status in ('rejected', 'reversed')
                       and (select coalesce(sum(e.amount_kobo), 0) from ledger_entries e
                            where e.transaction_id = t.id and e.ledger_account_id = a.id) <> 0),
         'rejected and reversed transactions net to zero on every account';
  assert not exists (select 1 from ledger_accounts a join groups g on g.id = a.group_id
                     where g.receiver_mode = 'holder' and a.kind in ('pool', 'member_balance')
                       and (select coalesce(sum(amount_kobo), 0) from ledger_entries e where e.ledger_account_id = a.id) < 0),
         'no holder pool or savings balance is negative';
  raise notice 'ok: ledger invariants hold across all flows';
end $$;
