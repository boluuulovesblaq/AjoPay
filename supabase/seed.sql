-- AjoPay: LOCAL development seed. Run by `supabase db reset`; never run it on a hosted project
-- (`supabase db push` does not run it).
--
-- Sign in with any of these (email + password), all with password  ajopay-local-1
--   bolu@ajopay.test    Bolu Odunlami
--   tunde@ajopay.test   Tunde Bakare
--   amaka@ajopay.test   Amaka Eze
--   chidi@ajopay.test   Chidi Okafor
--
-- Everything after the users is created through the real RPCs, acting as each user, so the data
-- passes every rule the app enforces. One group per template:
--   1 Office Esusu        ajo_p2p          Bolu organizes; schedule shifted 8 days back so cycle 2 is overdue;
--                                          Chidi's cycle-1 claim waits for Bolu to confirm
--   2 Lagos Devs Pool     managed_ajo      Tunde holds; Bolu's claim waits for Tunde; Tunde paid himself
--   3 Ileya Savings       group_savings    Amaka holds; Chidi saved 10,000 and has a 3,000 withdrawal to
--                                          confirm; Bolu's claim is disputed by Amaka
--   4 Church Roof Fund    project_fund     Chidi holds; open amounts toward a 2,000,000 target; one anonymous claim
--   5 Ada's Wedding Gift  quick_collection Bolu holds; approval required, Tunde's request is pending
-- No expense or guest payment is seeded: both need a real file in Storage, which SQL cannot upload.

-- ---------------------------------------------------------------------------
-- Users (the signup trigger creates their profiles and contributor rows)
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
       extensions.crypt('ajopay-local-1', extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', u.name), now(), now(),
       '', '', '', ''
from (values
  ('a0000000-0000-4000-8000-000000000001'::uuid, 'bolu@ajopay.test',  'Bolu Odunlami'),
  ('a0000000-0000-4000-8000-000000000002'::uuid, 'tunde@ajopay.test', 'Tunde Bakare'),
  ('a0000000-0000-4000-8000-000000000003'::uuid, 'amaka@ajopay.test', 'Amaka Eze'),
  ('a0000000-0000-4000-8000-000000000004'::uuid, 'chidi@ajopay.test', 'Chidi Okafor')
) as u(id, email, name);

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select u.id::text, u.id, jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
from auth.users u
where u.email like '%@ajopay.test';

-- ---------------------------------------------------------------------------
-- Session-only helpers
-- ---------------------------------------------------------------------------
-- act as a user for the RPCs that follow (auth.uid() reads this)
create function pg_temp.act(u uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true)
$$;
-- a user's membership id in a group
create function pg_temp.mid(g uuid, u uuid) returns uuid language sql as $$
  select id from public.group_members where group_id = g and user_id = u
$$;
-- a user's obligation in cycle n of a group
create function pg_temp.ob(g uuid, n int, u uuid) returns uuid language sql as $$
  select o.id from public.obligations o join public.cycles c on c.id = o.cycle_id
  where c.group_id = g and c.number = n and o.member_id = pg_temp.mid(g, u)
$$;

-- ---------------------------------------------------------------------------
-- Groups
-- ---------------------------------------------------------------------------
do $$
declare
  bolu  constant uuid := 'a0000000-0000-4000-8000-000000000001';
  tunde constant uuid := 'a0000000-0000-4000-8000-000000000002';
  amaka constant uuid := 'a0000000-0000-4000-8000-000000000003';
  chidi constant uuid := 'a0000000-0000-4000-8000-000000000004';
  bank_b uuid; bank_t uuid; bank_a uuid; bank_c uuid;
  g1 uuid; g2 uuid; g3 uuid; g4 uuid; g5 uuid;
  code text;
  tx uuid;
begin
  -- bank accounts (receiving accounts)
  perform pg_temp.act(bolu);  bank_b := add_bank_account('058', 'GTBank', '0123456781', 'BOLU ODUNLAMI');
  perform pg_temp.act(tunde); bank_t := add_bank_account('044', 'Access Bank', '0123456782', 'TUNDE BAKARE');
  perform pg_temp.act(amaka); bank_a := add_bank_account('057', 'Zenith Bank', '0123456783', 'AMAKA EZE');
  perform pg_temp.act(chidi); bank_c := add_bank_account('011', 'First Bank', '0123456784', 'CHIDI OKAFOR');

  -- 1. Office Esusu: peer-to-peer rotating circle, weekly 20,000 -------------------------------
  perform pg_temp.act(bolu);
  g1 := create_group(p_name => 'Office Esusu', p_template => 'ajo_p2p', p_amount_mode => 'fixed',
                     p_frequency => 'weekly', p_amount_kobo => 2000000, p_bank_account_id => bank_b,
                     p_description => 'Weekly esusu for the 4th floor. Pay the person whose turn it is.');
  code := (get_invite_code(g1, 'join')).code;
  perform pg_temp.act(tunde); perform join_with_code(code, bank_t);
  perform pg_temp.act(amaka); perform join_with_code(code, bank_a);
  perform pg_temp.act(chidi); perform join_with_code(code, bank_c);
  perform pg_temp.act(bolu);
  perform set_payout_positions(g1, array[pg_temp.mid(g1, bolu), pg_temp.mid(g1, tunde),
                                         pg_temp.mid(g1, amaka), pg_temp.mid(g1, chidi)]);
  perform start_group(g1);
  -- seed only: move the schedule 8 days into the past so there is history and an overdue cycle
  update cycles set due_date = due_date - 8 where group_id = g1;
  update groups set start_date = start_date - 8, end_date = end_date - 8 where id = g1;

  -- cycle 1 (Bolu receives): Tunde and Amaka confirmed, Chidi's claim waiting for Bolu
  perform pg_temp.act(tunde);
  tx := (claim_payment(g1, 2000000, pg_temp.ob(g1, 1, tunde), 'Week 1') ->> 'transaction_id')::uuid;
  perform pg_temp.act(bolu); perform confirm_transaction(tx);
  perform pg_temp.act(amaka);
  tx := (claim_payment(g1, 2000000, pg_temp.ob(g1, 1, amaka)) ->> 'transaction_id')::uuid;
  perform pg_temp.act(bolu); perform confirm_transaction(tx);
  perform pg_temp.act(chidi);
  perform claim_payment(g1, 2000000, pg_temp.ob(g1, 1, chidi), 'Sent from my Opay');
  -- cycle 2 (Tunde receives, now overdue): only Bolu has paid
  perform pg_temp.act(bolu);
  tx := (claim_payment(g1, 2000000, pg_temp.ob(g1, 2, bolu)) ->> 'transaction_id')::uuid;
  perform pg_temp.act(tunde); perform confirm_transaction(tx);

  -- 2. Lagos Devs Pool: managed ajo, Tunde holds, monthly 50,000 --------------------------------
  perform pg_temp.act(tunde);
  g2 := create_group(p_name => 'Lagos Devs Pool', p_template => 'managed_ajo', p_amount_mode => 'fixed',
                     p_frequency => 'monthly', p_amount_kobo => 5000000, p_bank_account_id => bank_t);
  code := (get_invite_code(g2, 'join')).code;
  perform pg_temp.act(bolu);  perform join_with_code(code, bank_b);
  perform pg_temp.act(amaka); perform join_with_code(code, bank_a);
  perform pg_temp.act(tunde);
  perform set_payout_positions(g2, array[pg_temp.mid(g2, amaka), pg_temp.mid(g2, tunde), pg_temp.mid(g2, bolu)]);
  perform start_group(g2);
  -- cycle 1 (Amaka receives, due today): Tunde records his own (self_recorded), Bolu's claim waits
  perform claim_payment(g2, 5000000, pg_temp.ob(g2, 1, tunde));
  perform pg_temp.act(bolu);
  perform claim_payment(g2, 5000000, pg_temp.ob(g2, 1, bolu), 'Transfer ref 2291');

  -- 3. Ileya Savings: group savings, Amaka holds, at least 5,000 weekly for 8 weeks -------------
  perform pg_temp.act(amaka);
  g3 := create_group(p_name => 'Ileya Savings', p_template => 'group_savings', p_amount_mode => 'minimum',
                     p_frequency => 'weekly', p_amount_kobo => 500000, p_total_cycles => 8,
                     p_bank_account_id => bank_a,
                     p_description => 'Save towards Ileya. Everyone keeps their own balance.');
  code := (get_invite_code(g3, 'join')).code;
  perform pg_temp.act(bolu);  perform join_with_code(code, bank_b);
  perform pg_temp.act(chidi); perform join_with_code(code, bank_c);
  perform pg_temp.act(amaka);
  perform start_group(g3);
  perform claim_payment(g3, 500000, pg_temp.ob(g3, 1, amaka));                 -- self_recorded
  perform pg_temp.act(chidi);
  tx := (claim_payment(g3, 1000000, pg_temp.ob(g3, 1, chidi), 'Double this week') ->> 'transaction_id')::uuid;
  perform pg_temp.act(amaka); perform confirm_transaction(tx);
  perform record_payout(g3, pg_temp.mid(g3, chidi), 300000, null, 'Chidi asked for 3,000 back');
  perform pg_temp.act(bolu);
  tx := (claim_payment(g3, 500000, pg_temp.ob(g3, 1, bolu)) ->> 'transaction_id')::uuid;
  perform pg_temp.act(amaka);
  perform raise_dispute(tx, 'No transfer with this reference on my statement');

  -- 4. Church Roof Fund: project fund, Chidi holds, open amounts, target 2,000,000 --------------
  perform pg_temp.act(chidi);
  g4 := create_group(p_name => 'Church Roof Fund', p_template => 'project_fund', p_amount_mode => 'open',
                     p_frequency => 'once', p_target_kobo => 200000000, p_bank_account_id => bank_c,
                     p_description => 'Replacing the roof of St. Peter''s before the rains.');
  code := (get_invite_code(g4, 'join')).code;
  perform pg_temp.act(bolu);  perform join_with_code(code, bank_b);
  perform pg_temp.act(tunde); perform join_with_code(code, bank_t);
  perform pg_temp.act(amaka); perform join_with_code(code, bank_a);
  perform pg_temp.act(chidi);
  perform claim_payment(g4, 10000000);                                          -- self_recorded
  perform pg_temp.act(bolu);
  tx := (claim_payment(g4, 5000000) ->> 'transaction_id')::uuid;
  perform pg_temp.act(chidi); perform confirm_transaction(tx);
  perform pg_temp.act(tunde);
  tx := (claim_payment(g4, 2500000) ->> 'transaction_id')::uuid;
  perform pg_temp.act(chidi); perform confirm_transaction(tx);
  perform pg_temp.act(amaka);
  perform claim_payment(g4, 1000000, p_is_anonymous => true);

  -- 5. Ada's Wedding Gift: quick collection, Bolu holds, approval required -----------------------
  perform pg_temp.act(bolu);
  g5 := create_group(p_name => 'Ada''s Wedding Gift', p_template => 'quick_collection', p_amount_mode => 'open',
                     p_frequency => 'once', p_target_kobo => 50000000, p_bank_account_id => bank_b,
                     p_require_join_approval => true,
                     p_description => 'A joint gift for Ada and Kunle. Any amount is welcome.');
  code := (get_invite_code(g5, 'join')).code;
  perform pg_temp.act(tunde); perform join_with_code(code, bank_t);         -- pending approval
  perform pg_temp.act(bolu);
  perform claim_payment(g5, 2000000);                                         -- self_recorded

  perform set_config('request.jwt.claims', '', true);
end $$;
