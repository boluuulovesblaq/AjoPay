-- AjoPay: row-level security and privileges.
--
-- The client reads tables only through the select policies below and writes NOTHING directly:
-- every write goes through a SECURITY DEFINER function (owned by postgres, which bypasses RLS).
-- anon can read no table and call only preview_invite and get_guest_receipt.
-- Internal helpers (names starting with _ and the ledger/notify writers) are callable by no client.
--
-- Future migrations: new tables and functions get NO client privileges by default (see the
-- default-privilege changes at the end). Enable RLS, add policies and grant explicitly.

-- ---------------------------------------------------------------------------
-- Row-level security: enable everywhere
-- ---------------------------------------------------------------------------
alter table public.profiles        enable row level security;
alter table public.bank_accounts   enable row level security;
alter table public.contributors    enable row level security;
alter table public.groups          enable row level security;
alter table public.group_members   enable row level security;
alter table public.cycles          enable row level security;
alter table public.obligations     enable row level security;
alter table public.transactions    enable row level security;
alter table public.attachments     enable row level security;
alter table public.ledger_accounts enable row level security;
alter table public.ledger_entries  enable row level security;
alter table public.invite_codes    enable row level security;
alter table public.code_attempts   enable row level security;   -- no policy: nobody reads it
alter table public.disputes        enable row level security;
alter table public.audit_log       enable row level security;
alter table public.notifications   enable row level security;

-- ---------------------------------------------------------------------------
-- Select policies (there are no insert/update/delete policies at all)
-- Helpers like can_manage_group are SECURITY DEFINER, so policies never recurse.
-- ---------------------------------------------------------------------------

-- own profile, or members (and join requests) of groups I manage
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid()
  or exists (select 1 from public.group_members gm
             where gm.user_id = profiles.id and public.can_manage_group(gm.group_id)));

create policy bank_accounts_select on public.bank_accounts for select to authenticated using (
  user_id = auth.uid());

-- my own contributor row, or payers into groups I manage
create policy contributors_select on public.contributors for select to authenticated using (
  user_id = auth.uid()
  or exists (select 1 from public.transactions t
             where t.payer_contributor_id = contributors.id and public.can_manage_group(t.group_id)));

create policy groups_select on public.groups for select to authenticated using (
  public.is_group_participant(id));

create policy group_members_select on public.group_members for select to authenticated using (
  user_id = auth.uid() or public.can_manage_group(group_id));

create policy cycles_select on public.cycles for select to authenticated using (
  public.is_group_member(group_id));

create policy obligations_select on public.obligations for select to authenticated using (
  public.can_manage_group(group_id) or public.is_my_member(member_id));

create policy transactions_select on public.transactions for select to authenticated using (
  public.can_manage_group(group_id)
  or payer_contributor_id = public.my_contributor_id()
  or public.is_my_member(recipient_member_id)
  or created_by = auth.uid());

-- children of a transaction: visible when the transaction is (the subquery runs under its policy)
create policy attachments_select on public.attachments for select to authenticated using (
  exists (select 1 from public.transactions t where t.id = attachments.transaction_id));

create policy ledger_entries_select on public.ledger_entries for select to authenticated using (
  exists (select 1 from public.transactions t where t.id = ledger_entries.transaction_id));

create policy disputes_select on public.disputes for select to authenticated using (
  exists (select 1 from public.transactions t where t.id = disputes.transaction_id));

create policy ledger_accounts_select on public.ledger_accounts for select to authenticated using (
  public.can_manage_group(group_id) or public.is_my_member(member_id));

create policy invite_codes_select on public.invite_codes for select to authenticated using (
  public.is_group_organizer(group_id));

create policy audit_log_select on public.audit_log for select to authenticated using (
  public.is_group_member(group_id));

create policy notifications_select on public.notifications for select to authenticated using (
  user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Table privileges: authenticated may only select (and RLS filters it); anon nothing
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;

-- safe without signing in
grant execute on function
  public.preview_invite(text),
  public.get_guest_receipt(text)
to anon, authenticated;

-- the app's RPCs
grant execute on function
  -- profile and bank
  public.update_my_profile(text, text),
  public.link_verified_phone(),
  public.add_bank_account(text, text, text, text),
  public.deactivate_bank_account(uuid),
  public.set_receiving_account(uuid, uuid),
  -- groups
  public.create_group(text, public.group_template, public.amount_mode, public.frequency, bigint, text,
                      public.receiver_mode, public.payout_mode, public.visibility_level, public.payout_order,
                      int, bigint, date, date, boolean, uuid, boolean, interval, int),
  public.update_group_details(uuid, text, text, boolean, bigint, date),
  public.update_group_visibility(uuid, public.visibility_level),
  public.cancel_group(uuid, text),
  public.set_payout_positions(uuid, uuid[]),
  public.start_group(uuid, date),
  -- links and membership
  public.get_invite_code(uuid, public.invite_link_type),
  public.regenerate_invite_code(uuid, public.invite_link_type, interval, int),
  public.join_with_code(text, uuid),
  public.request_to_join(text),
  public.set_member_status(uuid, public.member_status),
  public.update_my_membership(uuid, boolean, boolean),
  public.mark_notifications_read(uuid[]),
  -- money
  public.get_payment_details(uuid, uuid),
  public.claim_payment(uuid, bigint, uuid, text, text, boolean),
  public.confirm_transaction(uuid),
  public.reject_transaction(uuid, text),
  public.record_payout(uuid, uuid, bigint, uuid, text),
  public.record_expense(uuid, bigint, text, text),
  public.reverse_transaction(uuid, text),
  public.raise_dispute(uuid, text),
  public.resolve_dispute(uuid, public.txn_status, text),
  -- reads
  public.get_group_overview(uuid),
  public.get_my_dashboard(),
  -- used inside RLS and storage policies, which run as the caller
  public.is_group_member(uuid),
  public.is_group_participant(uuid),
  public.is_group_organizer(uuid),
  public.can_manage_group(uuid),
  public.is_my_member(uuid),
  public.my_contributor_id(),
  public._try_uuid(text)
to authenticated;

-- the guest-contribute edge function (service role key, server side only)
grant execute on function
  public.guest_contribute(text, text, text, bigint, text, text, boolean),
  public.preview_invite(text)
to service_role;

-- ---------------------------------------------------------------------------
-- Defaults for objects created by later migrations: no client access unless granted
-- ---------------------------------------------------------------------------
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;
