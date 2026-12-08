-- AjoPay: core schema
-- Ledger-only (option 3) now, built so a licensed payment rail (option 2) can plug in later.
-- All money is bigint kobo. Ledger entries are append-only and every transaction's entries sum to zero.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.group_template as enum ('ajo_p2p', 'managed_ajo', 'group_savings', 'project_fund', 'quick_collection');
create type public.receiver_mode as enum ('direct', 'holder');
create type public.payout_mode as enum ('rotating', 'individual', 'project');
create type public.payout_order as enum ('manual', 'random', 'first_come');
create type public.visibility_level as enum ('count', 'names', 'names_status', 'full');
create type public.amount_mode as enum ('fixed', 'minimum', 'open');
create type public.frequency as enum ('daily', 'weekly', 'biweekly', 'monthly', 'once');
create type public.group_status as enum ('draft', 'active', 'completed', 'cancelled');
create type public.member_status as enum ('pending', 'active', 'left', 'removed');
create type public.obligation_status as enum ('open', 'paid', 'waived');
create type public.txn_type as enum ('contribution', 'payout', 'withdrawal', 'expense', 'adjustment');
create type public.txn_status as enum ('claimed', 'confirmed', 'disputed', 'rejected', 'reversed');
create type public.payment_rail as enum ('manual', 'virtual_account');
create type public.ledger_account_kind as enum ('pool', 'member_balance', 'external', 'expenses');
create type public.invite_link_type as enum ('join', 'contribute');
create type public.dispute_status as enum ('open', 'resolved');

-- ---------------------------------------------------------------------------
-- People and bank details
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null check (length(trim(full_name)) between 2 and 120),
  email       text unique,
  phone       text unique check (phone ~ '^\+234[0-9]{10}$'),
  created_at  timestamptz not null default now()
);

-- Never updated except to deactivate: a change of account is a new row.
create table public.bank_accounts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  bank_code       text not null check (bank_code ~ '^[0-9A-Za-z]{3,10}$'),
  bank_name       text not null check (length(trim(bank_name)) between 2 and 80),
  account_number  text not null check (account_number ~ '^[0-9]{10}$'),
  account_name    text not null check (length(trim(account_name)) between 2 and 120),
  verified_at     timestamptz,
  deactivated_at  timestamptz,
  created_at      timestamptz not null default now()
);
create index bank_accounts_user_idx on public.bank_accounts (user_id);

-- Anyone who can pay: one row per person, reused across every group. user_id null = guest.
create table public.contributors (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid unique references public.profiles (id) on delete set null,
  name        text not null check (length(trim(name)) between 2 and 120),
  phone       text check (phone ~ '^\+234[0-9]{10}$'),
  created_at  timestamptz not null default now()
);
create unique index contributors_phone_uidx on public.contributors (phone) where phone is not null;

-- ---------------------------------------------------------------------------
-- Groups and membership
-- ---------------------------------------------------------------------------
create table public.groups (
  id                      uuid primary key default gen_random_uuid(),
  name                    text not null check (length(trim(name)) between 2 and 80),
  description             text check (length(description) <= 1000),
  template                public.group_template not null,
  receiver_mode           public.receiver_mode not null,
  payout_mode             public.payout_mode not null,
  payout_order            public.payout_order,
  visibility              public.visibility_level not null,
  holder_member_id        uuid,                    -- FK added below (circular with group_members)
  holder_bank_account_id  uuid references public.bank_accounts (id),
  holder_bank_changed_at  timestamptz,
  amount_mode             public.amount_mode not null,
  amount_kobo             bigint check (amount_kobo > 0),
  frequency               public.frequency not null,
  total_cycles            int check (total_cycles between 1 and 520),
  target_kobo             bigint check (target_kobo > 0),
  start_date              date,
  end_date                date,
  require_join_approval   boolean not null default false,
  status                  public.group_status not null default 'draft',
  created_by              uuid not null references public.profiles (id),
  created_at              timestamptz not null default now(),
  -- direct (peer-to-peer) groups only make sense as rotating circles
  constraint direct_is_rotating check (receiver_mode = 'holder' or payout_mode = 'rotating'),
  -- fixed and minimum need an amount; open does not
  constraint amount_present check (amount_mode = 'open' or amount_kobo is not null),
  -- rotating circles need a fixed amount and a payout order
  constraint rotating_rules check (payout_mode <> 'rotating' or (amount_mode = 'fixed' and payout_order is not null)),
  constraint dates_ordered check (end_date is null or start_date is null or end_date >= start_date)
);

create table public.group_members (
  id               uuid primary key default gen_random_uuid(),
  group_id         uuid not null references public.groups (id) on delete cascade,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  is_organizer     boolean not null default false,
  contributes      boolean not null default true,     -- false for a holder who only holds
  show_anonymous   boolean not null default false,    -- name hidden from other members
  status           public.member_status not null default 'pending',
  payout_position  int check (payout_position > 0),
  bank_account_id  uuid references public.bank_accounts (id),  -- where this member receives in this group
  bank_changed_at  timestamptz,
  pay_reference    text not null unique,              -- narration code for unscheduled payments
  joined_at        timestamptz not null default now(),
  unique (group_id, user_id)
);
create unique index group_members_position_uidx on public.group_members (group_id, payout_position)
  where payout_position is not null;
create index group_members_user_idx on public.group_members (user_id);

alter table public.groups
  add constraint groups_holder_member_fk foreign key (holder_member_id)
  references public.group_members (id) on delete set null;

-- ---------------------------------------------------------------------------
-- Schedule: what should happen
-- ---------------------------------------------------------------------------
create table public.cycles (
  id                   uuid primary key default gen_random_uuid(),
  group_id             uuid not null references public.groups (id) on delete cascade,
  number               int not null check (number > 0),
  due_date             date not null,
  recipient_member_id  uuid references public.group_members (id),   -- whose turn (rotating only)
  unique (group_id, number)
);

create table public.obligations (
  id               uuid primary key default gen_random_uuid(),
  group_id         uuid not null references public.groups (id) on delete cascade,
  cycle_id         uuid not null references public.cycles (id) on delete cascade,
  member_id        uuid not null references public.group_members (id),         -- payer
  payee_member_id  uuid references public.group_members (id),                  -- direct mode only
  amount_kobo      bigint not null check (amount_kobo > 0),
  reference_code   text not null unique,                                        -- narration code shown on the pay screen
  status           public.obligation_status not null default 'open',
  unique (cycle_id, member_id)
);
create index obligations_member_idx on public.obligations (member_id);
create index obligations_group_idx on public.obligations (group_id);

-- ---------------------------------------------------------------------------
-- Money: what was claimed
-- ---------------------------------------------------------------------------
create table public.transactions (
  id                    uuid primary key default gen_random_uuid(),
  group_id              uuid not null references public.groups (id) on delete cascade,
  type                  public.txn_type not null,
  obligation_id         uuid references public.obligations (id),
  payer_contributor_id  uuid references public.contributors (id),
  payer_member_id       uuid references public.group_members (id),     -- null for guests
  payer_display_name    text,                                           -- name a guest typed
  recipient_member_id   uuid references public.group_members (id),
  amount_kobo           bigint not null check (amount_kobo > 0),
  status                public.txn_status not null,
  rail                  public.payment_rail not null default 'manual',
  reference_code        text not null unique,                           -- receipt number
  narration_ref         text,                                           -- code the payer was told to use
  external_ref          text unique,                                    -- provider id in option 2; blocks duplicate webhooks
  receipt_token         text unique,                                    -- guest status-page secret
  is_anonymous          boolean not null default false,
  self_recorded         boolean not null default false,                 -- holder paid into own group
  note                  text check (length(note) <= 500),
  rejected_reason       text check (length(rejected_reason) <= 500),
  created_by            uuid references public.profiles (id),            -- null for guests
  claimed_at            timestamptz not null default now(),
  confirmed_at          timestamptz,
  confirmed_by          uuid references public.profiles (id),
  constraint contribution_has_payer check (type <> 'contribution' or payer_contributor_id is not null),
  constraint outflow_has_recipient check (type not in ('payout', 'withdrawal') or recipient_member_id is not null),
  constraint rejected_has_reason check (status <> 'rejected' or rejected_reason is not null),
  constraint confirmed_has_time check (status <> 'confirmed' or confirmed_at is not null)
);
create index transactions_group_idx on public.transactions (group_id, claimed_at desc);
create index transactions_payer_idx on public.transactions (payer_contributor_id);
create index transactions_obligation_idx on public.transactions (obligation_id);
create index transactions_status_idx on public.transactions (group_id, status);

create table public.attachments (
  id              uuid primary key default gen_random_uuid(),
  transaction_id  uuid not null references public.transactions (id) on delete cascade,
  storage_key     text not null unique,
  mime_type       text not null,
  size_bytes      int not null check (size_bytes > 0 and size_bytes <= 5242880),
  uploaded_by     uuid references public.profiles (id),
  uploaded_at     timestamptz not null default now()
);
create index attachments_tx_idx on public.attachments (transaction_id);

-- ---------------------------------------------------------------------------
-- Ledger: what was confirmed (append-only, double-entry)
-- ---------------------------------------------------------------------------
create table public.ledger_accounts (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.groups (id) on delete cascade,
  kind       public.ledger_account_kind not null,
  member_id  uuid references public.group_members (id),
  constraint member_balance_has_member check ((kind = 'member_balance') = (member_id is not null)),
  unique nulls not distinct (group_id, kind, member_id)
);

create table public.ledger_entries (
  id                 uuid primary key default gen_random_uuid(),
  transaction_id     uuid not null references public.transactions (id),
  ledger_account_id  uuid not null references public.ledger_accounts (id),
  amount_kobo        bigint not null check (amount_kobo <> 0),   -- signed: + in, - out
  created_at         timestamptz not null default now()
);
create index ledger_entries_account_idx on public.ledger_entries (ledger_account_id);
create index ledger_entries_tx_idx on public.ledger_entries (transaction_id);

-- ---------------------------------------------------------------------------
-- Links, disputes, audit, notifications
-- ---------------------------------------------------------------------------
create table public.invite_codes (
  id                 uuid primary key default gen_random_uuid(),
  group_id           uuid not null references public.groups (id) on delete cascade,
  code               text not null unique check (code ~ '^[A-HJKMNP-Z2-9]{8}$'),
  link_type          public.invite_link_type not null,
  rotation_interval  interval,                -- null = never scrambles
  expires_at         timestamptz,
  max_uses           int check (max_uses > 0),
  use_count          int not null default 0,
  revoked_at         timestamptz,
  revoke_reason      text check (revoke_reason in ('rotated', 'regenerated')),
  created_by         uuid references public.profiles (id),
  created_at         timestamptz not null default now()
);
-- one live code per group and link type
create unique index invite_codes_live_uidx on public.invite_codes (group_id, link_type) where revoked_at is null;

create table public.code_attempts (
  id          bigint generated always as identity primary key,
  user_id     uuid not null,
  succeeded   boolean not null,
  created_at  timestamptz not null default now()
);
create index code_attempts_user_idx on public.code_attempts (user_id, created_at desc);

create table public.disputes (
  id                  uuid primary key default gen_random_uuid(),
  transaction_id      uuid not null references public.transactions (id) on delete cascade,
  status_before       public.txn_status not null,
  raised_by           uuid not null references public.profiles (id),
  reason              text not null check (length(trim(reason)) between 3 and 1000),
  status              public.dispute_status not null default 'open',
  resolution          text check (length(resolution) <= 1000),
  resolved_by         uuid references public.profiles (id),
  resolved_at         timestamptz,
  created_at          timestamptz not null default now()
);
create unique index disputes_open_uidx on public.disputes (transaction_id) where status = 'open';

create table public.audit_log (
  id          bigint generated always as identity primary key,
  group_id    uuid references public.groups (id) on delete cascade,
  actor_id    uuid references public.profiles (id),
  action      text not null,
  old_value   jsonb,
  new_value   jsonb,
  created_at  timestamptz not null default now()
);
create index audit_log_group_idx on public.audit_log (group_id, created_at desc);

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  type        text not null,
  payload     jsonb not null default '{}'::jsonb,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Guard rails enforced by the database itself
-- ---------------------------------------------------------------------------

-- Ledger entries and audit log can never be changed or deleted.
create function public.forbid_change() returns trigger language plpgsql as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = 'P0001';
end $$;

create trigger ledger_entries_append_only before update or delete on public.ledger_entries
  for each row execute function public.forbid_change();
create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function public.forbid_change();

-- Every transaction's ledger entries must sum to zero (checked at commit).
create function public.check_ledger_balanced() returns trigger language plpgsql as $$
declare
  total bigint;
begin
  select coalesce(sum(amount_kobo), 0) into total
  from public.ledger_entries where transaction_id = new.transaction_id;
  if total <> 0 then
    raise exception 'ledger entries for transaction % do not balance (%)', new.transaction_id, total;
  end if;
  return null;
end $$;

create constraint trigger ledger_entries_balanced after insert on public.ledger_entries
  deferrable initially deferred for each row execute function public.check_ledger_balanced();

-- The facts of a transaction (who, what, how much) never change; only its status moves.
create function public.guard_transaction_facts() returns trigger language plpgsql as $$
begin
  if new.group_id <> old.group_id
     or new.type <> old.type
     or new.amount_kobo <> old.amount_kobo
     or (new.payer_contributor_id is distinct from old.payer_contributor_id
         -- only link_verified_phone() may move guest history onto a verified account
         and coalesce(current_setting('ajopay.allow_contributor_merge', true), 'off') <> 'on')
     or new.payer_member_id is distinct from old.payer_member_id
     or new.recipient_member_id is distinct from old.recipient_member_id
     or new.obligation_id is distinct from old.obligation_id
     or new.reference_code <> old.reference_code then
    raise exception 'transaction facts are immutable; record a reversal instead';
  end if;
  return new;
end $$;

create trigger transactions_facts_immutable before update on public.transactions
  for each row execute function public.guard_transaction_facts();

-- Bank accounts: only deactivation and verification may change.
create function public.guard_bank_account() returns trigger language plpgsql as $$
begin
  if new.user_id <> old.user_id
     or new.bank_code <> old.bank_code
     or new.account_number <> old.account_number
     or new.account_name <> old.account_name
     or new.bank_name <> old.bank_name then
    raise exception 'bank accounts cannot be edited; add a new one';
  end if;
  return new;
end $$;

create trigger bank_accounts_immutable before update on public.bank_accounts
  for each row execute function public.guard_bank_account();
