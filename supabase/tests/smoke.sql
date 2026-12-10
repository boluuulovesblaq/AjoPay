-- Smoke test: managed ajo from creation to payout, plus the main guards.
-- Run on a fresh database after local_shim.sql and the migrations. NOTICE lines saying
-- 'blocked as expected' are passes; 'SHOULD HAVE FAILED' is a failure.

\set ON_ERROR_STOP 1
insert into auth.users (id, email, raw_user_meta_data) values
 ('11111111-1111-1111-1111-111111111111','bolu@test.ng','{"full_name":"Bolu Odunlami"}'),
 ('22222222-2222-2222-2222-222222222222','tunde@test.ng','{"full_name":"Tunde Bakare"}'),
 ('33333333-3333-3333-3333-333333333333','amaka@test.ng','{"full_name":"Amaka Eze"}');
create temp table ctx(k text primary key, v text);
grant all on ctx to authenticated;
-- as Bolu
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
insert into ctx select 'bank_b', add_bank_account('058','GTBank','0123456789','BOLU ODUNLAMI');
insert into ctx select 'g', create_group(p_name=>'Lagos Devs Pool', p_template=>'managed_ajo', p_amount_mode=>'fixed', p_frequency=>'weekly', p_amount_kobo=>5000000, p_bank_account_id=>(select v::uuid from ctx where k='bank_b'));
insert into ctx select 'code', (get_invite_code((select v::uuid from ctx where k='g'),'join')).code;
-- Tunde joins
select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222"}',false);
insert into ctx select 'bank_t', add_bank_account('044','Access','1111111111','TUNDE BAKARE');
select join_with_code((select v from ctx where k='code'), (select v::uuid from ctx where k='bank_t'));
select join_with_code('NOPE1234');
-- Amaka joins
select set_config('request.jwt.claims','{"sub":"33333333-3333-3333-3333-333333333333"}',false);
insert into ctx select 'bank_a', add_bank_account('057','Zenith','2222222222','AMAKA EZE');
select join_with_code(lower((select v from ctx where k='code')), (select v::uuid from ctx where k='bank_a'));
-- Bolu starts
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
select start_group((select v::uuid from ctx where k='g'));
select number, due_date, (select full_name from profiles p join group_members m on m.user_id=p.id where m.id=recipient_member_id) recipient from cycles order by number;
-- Tunde pays his first open obligation
select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222"}',false);
insert into ctx select 'ob', o.id from obligations o join group_members m on m.id=o.member_id join cycles c on c.id=o.cycle_id where m.user_id='22222222-2222-2222-2222-222222222222' order by c.number limit 1;
select get_payment_details((select v::uuid from ctx where k='g'), (select v::uuid from ctx where k='ob')) ->> 'account_name' as pays_to;
insert into ctx select 'tx', claim_payment((select v::uuid from ctx where k='g'), 5000000, (select v::uuid from ctx where k='ob')) ->> 'transaction_id';
-- Tunde cannot confirm his own claim
do $$ begin perform confirm_transaction((select v::uuid from ctx where k='tx')); raise exception 'SHOULD HAVE FAILED'; exception when others then raise notice 'blocked as expected: %', sqlerrm; end $$;
-- Bolu (holder) confirms
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
select confirm_transaction((select v::uuid from ctx where k='tx'));
select a.kind, sum(e.amount_kobo) from ledger_entries e join ledger_accounts a on a.id=e.ledger_account_id group by a.kind order by 1;
select status from obligations where id=(select v::uuid from ctx where k='ob');
-- ledger is append-only
do $$ begin update ledger_entries set amount_kobo = 1; raise exception 'SHOULD HAVE FAILED'; exception when others then raise notice 'blocked as expected: %', sqlerrm; end $$;
-- payout more than held is refused, exact amount works
do $$ begin perform record_payout((select v::uuid from ctx where k='g'), (select id from group_members where user_id='22222222-2222-2222-2222-222222222222'), 9000000); raise exception 'SHOULD HAVE FAILED'; exception when others then raise notice 'blocked as expected: %', sqlerrm; end $$;
select record_payout((select v::uuid from ctx where k='g'), (select id from group_members where user_id='22222222-2222-2222-2222-222222222222'), 5000000) ->> 'status';
select preview_invite((select v from ctx where k='code')) ->> 'reason' as join_link_after_start;

-- ---------------------------------------------------------------------------
-- Read functions and visibility (state here: Tunde paid cycle 1 and it is confirmed,
-- a 50,000 payout to Tunde is claimed by the holder, Amaka has not paid).
-- Failed checks stop the run with an assert error.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
 ('44444444-4444-4444-4444-444444444444','chidi@test.ng','{"full_name":"Chidi Okafor"}');

-- Bolu (organizer + holder) sees everything
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$
declare o jsonb := get_group_overview((select v::uuid from ctx where k='g'));
begin
  assert o->'me'->>'effective_visibility' = 'full', 'manager gets full';
  assert jsonb_array_length(o->'members') = 3, 'manager sees 3 members';
  assert (select bool_and(x ? 'paid_kobo') from jsonb_array_elements(o->'members') x), 'manager sees amounts';
  assert (o->'totals'->>'held_kobo')::bigint = 5000000, 'held is 50,000';
  assert jsonb_array_length(o->'activity') = 2, 'manager sees contribution and payout';
  assert jsonb_array_length(o->'cycles') = 3, 'three cycles';
  assert o->'pending_members' = '[]'::jsonb, 'organizer gets pending list';
  raise notice 'ok: manager overview';
end $$;
select jsonb_pretty(get_group_overview((select v::uuid from ctx where k='g')) -> 'cycles' -> 0) as cycle_1_as_manager;

-- Amaka (plain member, group visibility names_status)
select set_config('request.jwt.claims','{"sub":"33333333-3333-3333-3333-333333333333"}',false);
do $$
declare
  o jsonb := get_group_overview((select v::uuid from ctx where k='g'));
  tunde jsonb;
begin
  assert o->'me'->>'effective_visibility' = 'names_status', 'member gets group level';
  assert o->'me'->>'state' = 'due', 'Amaka cycle 1 is due today';
  assert (o->'me'->>'owed_kobo')::bigint = 5000000, 'Amaka owes 50,000';
  assert o->'pending_members' = 'null'::jsonb, 'no pending list for members';
  select x into tunde from jsonb_array_elements(o->'members') x where x->>'name' = 'Tunde Bakare';
  assert tunde->>'state' = 'scheduled', 'Tunde paid cycle 1, next is scheduled';
  assert not tunde ? 'paid_kobo', 'no amounts below full';
  assert (o->'totals'->>'held_kobo')::bigint = 5000000, 'every member sees Held';
  assert jsonb_array_length(o->'activity') = 1, 'only the confirmed contribution (payout still claimed)';
  assert o->'activity'->0->'amount_kobo' = 'null'::jsonb, 'no amount in others activity';
  assert jsonb_array_length(o->'cycles'->0->'cells') = 2, 'all cells at names_status';
  raise notice 'ok: member overview at names_status';
end $$;

-- Tunde's dashboard: payout to confirm, nothing due
select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222"}',false);
do $$
declare d jsonb := get_my_dashboard();
begin
  assert jsonb_array_length(d->'to_confirm') = 1 and d->'to_confirm'->0->>'type' = 'payout', 'payout awaiting Tunde';
  assert d->'to_confirm'->0->>'payer_name' = 'Bolu Odunlami', 'payout comes from the holder';
  assert jsonb_array_length(d->'to_pay') = 0, 'Tunde owes nothing now';
  assert jsonb_array_length(d->'saving') = 1 and (d->'saving'->0->>'paid_kobo')::bigint = 5000000, 'Tunde paid 50,000';
  assert (d->'saving'->0->'my_turn'->>'cycle_number')::int = 2, 'Tunde receives in cycle 2';
  raise notice 'ok: Tunde dashboard';
end $$;

-- Amaka's and Bolu's dashboards
select set_config('request.jwt.claims','{"sub":"33333333-3333-3333-3333-333333333333"}',false);
do $$
declare d jsonb := get_my_dashboard();
begin
  assert jsonb_array_length(d->'to_pay') = 1 and d->'to_pay'->0->>'state' = 'due', 'Amaka has one due';
  assert (d->'totals'->>'owed_kobo')::bigint = 5000000, 'Amaka owes 50,000';
  assert jsonb_array_length(d->'holding') = 0, 'Amaka holds nothing';
  raise notice 'ok: Amaka dashboard';
end $$;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$
declare d jsonb := get_my_dashboard();
begin
  assert jsonb_array_length(d->'holding') = 1, 'Bolu holds one group';
  assert (d->'totals'->>'held_kobo')::bigint = 5000000, 'Bolu holds 50,000';
  assert jsonb_array_length(d->'saving') = 1, 'Bolu also contributes';
  assert jsonb_array_length(d->'to_confirm') = 0, 'nothing for Bolu to confirm';
  raise notice 'ok: Bolu dashboard';
end $$;

-- Tighten to count: Amaka sees only herself and the holder, no one else's activity, only her cells
select update_group_visibility((select v::uuid from ctx where k='g'), 'count');
select set_config('request.jwt.claims','{"sub":"33333333-3333-3333-3333-333333333333"}',false);
do $$
declare o jsonb := get_group_overview((select v::uuid from ctx where k='g'));
begin
  assert jsonb_array_length(o->'members') = 2, 'count: me + holder';
  assert not exists (select 1 from jsonb_array_elements(o->'members') x where x->>'name' = 'Tunde Bakare'), 'Tunde hidden';
  assert jsonb_array_length(o->'activity') = 0, 'count: no one else''s activity';
  assert (select bool_and(jsonb_array_length(c->'cells') <= 1) from jsonb_array_elements(o->'cycles') c), 'count: own cells only';
  assert o->'cycles'->1->'recipient'->'name' = 'null'::jsonb, 'count: Tunde''s turn has no name';
  assert (o->'group'->>'member_count')::int = 3, 'count still shows the count';
  raise notice 'ok: count visibility';
end $$;

-- Amaka goes anonymous, group at names: Tunde sees "Anonymous", Bolu sees her name
select update_my_membership((select v::uuid from ctx where k='g'), p_show_anonymous => true);
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
select update_group_visibility((select v::uuid from ctx where k='g'), 'names');
do $$
declare o jsonb := get_group_overview((select v::uuid from ctx where k='g'));
begin
  assert exists (select 1 from jsonb_array_elements(o->'members') x where x->>'name' = 'Amaka Eze'), 'manager sees real name';
  raise notice 'ok: manager sees anonymous member';
end $$;
select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222"}',false);
do $$
declare o jsonb := get_group_overview((select v::uuid from ctx where k='g'));
begin
  assert jsonb_array_length(o->'members') = 3, 'names: everyone listed';
  assert exists (select 1 from jsonb_array_elements(o->'members') x where x->>'name' = 'Anonymous'), 'Amaka is Anonymous';
  assert not exists (select 1 from jsonb_array_elements(o->'members') x where x ? 'state' and x->>'is_me' = 'false'), 'names: no states';
  raise notice 'ok: anonymous at names';
end $$;

-- An outsider gets nothing
select set_config('request.jwt.claims','{"sub":"44444444-4444-4444-4444-444444444444"}',false);
do $$ begin perform get_group_overview((select v::uuid from ctx where k='g')); raise exception 'SHOULD HAVE FAILED'; exception when others then raise notice 'blocked as expected: %', sqlerrm; end $$;

-- ---------------------------------------------------------------------------
-- Row-level security and privileges, as the real client roles.
-- Group visibility is now 'names'; Tunde has 1 confirmed contribution and 1 claimed payout.
-- ---------------------------------------------------------------------------

-- Tunde: plain member
select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222"}',false);
set role authenticated;
do $$
declare me uuid := '22222222-2222-2222-2222-222222222222';
begin
  assert (select count(*) from groups) = 1, 'sees his group';
  assert (select count(*) from group_members) = 1, 'only his own membership row';
  assert (select count(*) from profiles) = 1, 'only his own profile';
  assert (select count(*) from bank_accounts) = 1, 'only his own bank account';
  assert (select count(*) from contributors) = 1, 'only his own contributor row';
  assert (select count(*) from transactions) = 2, 'his contribution and his payout';
  assert (select count(*) from ledger_entries) = 2, 'entries of his confirmed contribution only';
  assert (select count(*) from obligations) = 2, 'his own obligations (cycles 1 and 3)';
  assert (select count(*) from cycles) = 3, 'all cycles of his group';
  assert (select count(*) from invite_codes) = 0, 'invite codes are organizer-only';
  assert (select count(*) from code_attempts) = 0, 'code attempts are never readable';
  assert (select count(*) from notifications where user_id <> me) = 0, 'only his notifications';
  assert (select count(*) from audit_log) > 0, 'members read the audit log';
  raise notice 'ok: RLS as a member';
end $$;

-- every direct write is refused with a privilege error
do $$
declare
  stmt text;
  stmts text[] := array[
    $q$insert into notifications (user_id, type) values ('22222222-2222-2222-2222-222222222222', 'x')$q$,
    $q$update groups set name = 'Hacked'$q$,
    $q$update obligations set status = 'paid'$q$,
    $q$delete from transactions$q$,
    $q$insert into ledger_entries (transaction_id, ledger_account_id, amount_kobo) select transaction_id, ledger_account_id, 1 from ledger_entries limit 1$q$,
    $q$select _post_ledger(id) from transactions limit 1$q$,
    $q$select _notify('22222222-2222-2222-2222-222222222222', 'x', '{}')$q$,
    $q$select guest_contribute('X', 'Guest', '08012345678', 100, 'a/guest/b')$q$];
begin
  foreach stmt in array stmts loop
    begin
      execute stmt;
      raise exception 'SHOULD HAVE FAILED: %', stmt;
    exception when insufficient_privilege then null;
    end;
  end loop;
  raise notice 'ok: % direct writes and internal calls refused', cardinality(stmts);
end $$;
select (get_my_dashboard() -> 'totals' ->> 'to_confirm_count') as rpc_still_works_for_tunde;
reset role;

-- Bolu: organizer + holder sees the whole group
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
set role authenticated;
do $$ begin
  assert (select count(*) from group_members) = 3, 'manager sees every membership';
  assert (select count(*) from profiles) = 3, 'manager sees members profiles';
  assert (select count(*) from bank_accounts) = 1, 'but only his own bank accounts';
  assert (select count(*) from transactions) = 2, 'every transaction in the group';
  assert (select count(*) from obligations) = 6, 'every obligation (3 cycles x 2 payers)';
  assert (select count(*) from invite_codes) = 2, 'join and contribute codes';
  assert (select count(*) from contributors) = 2, 'himself and Tunde (a payer)';
  raise notice 'ok: RLS as a manager';
end $$;
reset role;

-- Chidi: signed in, in no group
select set_config('request.jwt.claims','{"sub":"44444444-4444-4444-4444-444444444444"}',false);
set role authenticated;
do $$ begin
  assert (select count(*) from groups) = 0, 'outsider sees no group';
  assert (select count(*) from transactions) = 0, 'no transactions';
  assert (select count(*) from cycles) = 0, 'no cycles';
  assert (select count(*) from profiles) = 1, 'only himself';
  raise notice 'ok: RLS as an outsider';
end $$;
reset role;

-- anon: no tables, only the two public functions
select set_config('request.jwt.claims','',false);
grant select on ctx to anon;
set role anon;
do $$
declare stmt text;
begin
  foreach stmt in array array['select count(*) from groups', 'select count(*) from profiles',
                              'select get_my_dashboard()', 'select join_with_code(''ABCDEFGH'')'] loop
    begin
      execute stmt;
      raise exception 'SHOULD HAVE FAILED: %', stmt;
    exception when insufficient_privilege then null;
    end;
  end loop;
  assert (preview_invite((select v from ctx where k='code')) ->> 'reason') = 'already_started', 'anon can preview a link';
  assert get_guest_receipt('nope') is null, 'anon receipt lookup returns nothing for a bad token';
  raise notice 'ok: anon locked down';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Receipts bucket (as the real authenticated role)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222"}',false);
set role authenticated;
do $$
declare
  g text := (select v from ctx where k='g');
  tunde text := '22222222-2222-2222-2222-222222222222';
  amaka text := '33333333-3333-3333-3333-333333333333';
  bad text;
  n int;
begin
  -- Tunde uploads into his own folder of his group, then claims cycle 3 with it
  insert into storage.objects (bucket_id, name, owner, metadata)
  values ('receipts', g || '/' || tunde || '/pay-c3.jpg', tunde::uuid, '{"mimetype":"image/jpeg","size":48213}');
  perform claim_payment(g::uuid, 5000000,
    (select o.id from obligations o join cycles c on c.id = o.cycle_id order by c.number desc limit 1),
    'cycle 3 early', g || '/' || tunde || '/pay-c3.jpg');
  assert (select count(*) from attachments) = 1, 'attachment linked to the claim';

  -- uploads anywhere else are refused
  foreach bad in array array[
      g || '/' || amaka || '/fake.jpg',           -- someone else's folder
      g || '/' || tunde || '/sub/deep.jpg',       -- wrong depth
      gen_random_uuid() || '/' || tunde || '/x.jpg',  -- a group he is not in
      'not-a-uuid/' || tunde || '/x.jpg'] loop
    begin
      insert into storage.objects (bucket_id, name, owner, metadata) values ('receipts', bad, tunde::uuid, '{}');
      raise exception 'SHOULD HAVE FAILED: %', bad;
    exception when insufficient_privilege then null;
    end;
  end loop;

  -- no replacing or deleting evidence
  update storage.objects set name = name || '.bak' where bucket_id = 'receipts';
  get diagnostics n = row_count;
  assert n = 0, 'update changes nothing';
  delete from storage.objects where bucket_id = 'receipts';
  get diagnostics n = row_count;
  assert n = 0, 'delete removes nothing';
  assert (select count(*) from storage.objects) = 1, 'Tunde sees his upload';
  raise notice 'ok: receipts upload rules';
end $$;
reset role;

select set_config('request.jwt.claims','{"sub":"33333333-3333-3333-3333-333333333333"}',false);
set role authenticated;
do $$ begin
  assert (select count(*) from storage.objects) = 0, 'Amaka cannot see Tunde''s receipt';
  begin
    insert into storage.objects (bucket_id, name, owner, metadata)
    values ('receipts', (select v from ctx where k='g') || '/22222222-2222-2222-2222-222222222222/x.jpg', null, '{}');
    raise exception 'SHOULD HAVE FAILED';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok: receipts hidden from other members';
end $$;
reset role;

select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
set role authenticated;
do $$ begin
  assert (select count(*) from storage.objects) = 1, 'holder sees the receipt to confirm';
  raise notice 'ok: receipts visible to the holder';
end $$;
reset role;

select set_config('request.jwt.claims','{"sub":"44444444-4444-4444-4444-444444444444"}',false);
set role authenticated;
do $$ begin
  assert (select count(*) from storage.objects) = 0, 'outsider sees no receipts';
  raise notice 'ok: receipts hidden from outsiders';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Bank accounts verified with Paystack (migration 000008). The edge function runs as service_role.
-- ---------------------------------------------------------------------------
-- the app can no longer add a typed (unverified) account, nor call the server-only functions
select set_config('request.jwt.claims','{"sub":"44444444-4444-4444-4444-444444444444"}',false);
set role authenticated;
do $$ begin perform add_bank_account('058','GTBank','9999999999','ANY NAME I LIKE'); raise exception 'SHOULD HAVE FAILED'; exception when insufficient_privilege then raise notice 'blocked as expected: %', sqlerrm; end $$;
do $$ begin perform save_verified_bank_account('44444444-4444-4444-4444-444444444444','058','GTBank','9999999999','FAKE'); raise exception 'SHOULD HAVE FAILED'; exception when insufficient_privilege then raise notice 'blocked as expected: %', sqlerrm; end $$;
do $$ begin perform note_bank_lookup('44444444-4444-4444-4444-444444444444'); raise exception 'SHOULD HAVE FAILED'; exception when insufficient_privilege then raise notice 'blocked as expected: %', sqlerrm; end $$;
do $$ begin perform count(*) from bank_lookups; raise exception 'SHOULD HAVE FAILED'; exception when insufficient_privilege then raise notice 'blocked as expected: %', sqlerrm; end $$;
reset role;

set role service_role;
do $$
declare u uuid := '44444444-4444-4444-4444-444444444444'; r jsonb; r2 jsonb; i int;
begin
  r := save_verified_bank_account(u, '058', 'GTBank', '9999999999', 'CHIDI OKAFOR');
  assert (select verified_at is not null from bank_accounts where id = (r->>'id')::uuid), 'saved as verified';
  assert r->>'account_name' = 'CHIDI OKAFOR' and r->>'bank_name' = 'GTBank', 'returns the saved account';
  r2 := save_verified_bank_account(u, '058', 'GTBank', '9999999999', 'chidi okafor');
  assert r2->>'id' = r->>'id', 'saving the same account again reuses it';
  begin perform save_verified_bank_account(u, '058', 'GTBank', '12345', 'X Y'); assert false, 'bad number accepted';
  exception when others then assert sqlerrm = 'invalid_input', sqlerrm; end;
  -- 5-account limit (Chidi now has 1)
  for i in 1..4 loop perform save_verified_bank_account(u, '044', 'Access Bank', '800000000' || i, 'CHIDI OKAFOR'); end loop;
  begin perform save_verified_bank_account(u, '044', 'Access Bank', '8000000009', 'CHIDI OKAFOR'); assert false, '6th account accepted';
  exception when others then assert sqlerrm = 'too_many_bank_accounts', sqlerrm; end;
  -- lookup limit: 10 per 10 minutes
  for i in 1..10 loop perform note_bank_lookup(u); end loop;
  begin perform note_bank_lookup(u); assert false, '11th lookup allowed';
  exception when others then assert sqlerrm = 'too_many_requests', sqlerrm; end;
  begin perform note_bank_lookup('00000000-0000-0000-0000-000000000000'); assert false, 'unknown user allowed';
  exception when others then assert sqlerrm = 'not_authenticated', sqlerrm; end;
  raise notice 'ok: verified bank accounts and lookup limit';
end $$;
reset role;

-- the owner sees the verified account through RLS
select set_config('request.jwt.claims','{"sub":"44444444-4444-4444-4444-444444444444"}',false);
set role authenticated;
do $$ begin
  assert (select count(*) from bank_accounts where verified_at is not null) = 5, 'owner sees own verified accounts';
  raise notice 'ok: verified accounts readable by owner';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Hide amounts on the server (migration 000009). Tunde has a payout waiting for him to confirm.
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222"}',false);
set role authenticated;
do $$
declare d jsonb; o jsonb; g uuid; a jsonb; masked int := 0; kept int := 0;
begin
  d := get_my_dashboard();
  assert d->>'amounts_hidden' = 'false' and (d->'totals'->>'paid_kobo')::bigint > 0, 'amounts shown by default';
  assert set_hide_amounts(true), 'turned on';

  d := get_my_dashboard();
  assert d->>'amounts_hidden' = 'true', 'flag set';
  assert d->'totals'->'paid_kobo' = 'null'::jsonb and d->'totals'->'to_confirm_kobo' = 'null'::jsonb, 'totals hidden';
  assert (select bool_and(x->'paid_kobo' = 'null'::jsonb and x->'balance_kobo' = 'null'::jsonb) from jsonb_array_elements(d->'saving') x), 'group cards hidden';
  assert jsonb_array_length(d->'to_confirm') = 1 and (d->'to_confirm'->0->>'amount_kobo')::bigint = 5000000, 'payout to confirm keeps its amount';
  assert d::text !~ '"(paid|owed|held|balance|received|claimed|target|awaiting)_kobo": [0-9]', 'no balance or total leaks anywhere';

  g := (d->'saving'->0->>'group_id')::uuid;
  o := get_group_overview(g);
  assert o->>'amounts_hidden' = 'true', 'overview flag';
  assert o->'totals'->'held_kobo' = 'null'::jsonb and o->'me'->'paid_kobo' = 'null'::jsonb and o->'group'->'amount_kobo' = 'null'::jsonb, 'overview totals hidden';
  assert (select bool_and(m->'balance_kobo' = 'null'::jsonb) from jsonb_array_elements(o->'members') m), 'member numbers hidden';
  for a in select * from jsonb_array_elements(o->'activity') loop
    if a->>'status' = 'claimed' and a->>'type' = 'payout' then
      assert (a->>'amount_kobo')::bigint = 5000000, 'payout to confirm keeps its amount in activity'; kept := kept + 1;
    else
      assert a->'amount_kobo' = 'null'::jsonb, 'other activity hidden'; masked := masked + 1;
    end if;
  end loop;
  assert kept = 1 and masked >= 1, format('activity kept %s masked %s', kept, masked);

  perform set_hide_amounts(false);
  assert (get_my_dashboard()->'totals'->>'paid_kobo')::bigint > 0, 'amounts back when turned off';
  raise notice 'ok: hide amounts on the server';
end $$;
-- the full versions are not callable from the app
do $$ begin perform _get_my_dashboard_full(); raise exception 'SHOULD HAVE FAILED'; exception when insufficient_privilege then raise notice 'blocked as expected: %', sqlerrm; end $$;
do $$ begin perform _get_group_overview_full(gen_random_uuid()); raise exception 'SHOULD HAVE FAILED'; exception when insufficient_privilege then raise notice 'blocked as expected: %', sqlerrm; end $$;
reset role;
set role anon;
do $$ begin perform set_hide_amounts(true); raise exception 'SHOULD HAVE FAILED'; exception when insufficient_privilege then raise notice 'blocked as expected: %', sqlerrm; end $$;
reset role;
