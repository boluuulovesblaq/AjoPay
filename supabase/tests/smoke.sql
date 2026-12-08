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
