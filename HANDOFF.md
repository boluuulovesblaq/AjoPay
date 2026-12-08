# AjoPay — handoff (8 Dec 2026)

Phase 1 (Supabase backend) is about half done. Three migrations are written and pass a smoke
test against Postgres 16. This file has the decisions, what exists, and exactly what is left.

Full product spec (with diagrams): "AjoPay — Product Spec" Claude Doc —
https://claude.ai/artifact/NUtQejQh1yu8hQCAwYb339 (needs the owner's login; everything needed
to continue is summarised below).

---

## 1. Key decisions

| Decision | Choice |
| --- | --- |
| Money handling v1 | Ledger only: show account details, members transfer by bank, receiver confirms |
| Money handling later | Licensed partner rail: dedicated accounts, webhook calls `confirm_transaction` |
| Group model | One `groups` row with 3 settings + templates |
| Ledger | Append-only, double-entry, kobo |
| Backend | Supabase |
| Frontend | Vite + React + TS + Tailwind v4 (`@tailwindcss/vite`) + Framer Motion |

### Group settings
- **receiver_mode**: `direct` (members pay each other) | `holder` (everyone pays one person)
- **payout_mode**: `rotating` | `individual` (own balance) | `project` (pooled, spent with receipts)
- **visibility** (what members see of each other): `count` | `names` | `names_status` | `full`.
  Organizer and holder always see everything; each member always sees their own record.

### Templates
| Template | Receiver | Payout | Default visibility |
| --- | --- | --- | --- |
| ajo_p2p | direct | rotating | names_status |
| managed_ajo | holder | rotating | names_status |
| group_savings | holder | individual | names |
| project_fund | holder | project | full |
| quick_collection | holder | project | full |

### Rules
- Roles belong to a membership: one account can organize, hold, contribute, and be anonymous, across any number of groups.
- Holder groups always show every member **Held** (pool + member balances) and **Awaiting confirmation** (sum of `claimed`). Expenses are NOT part of Held.
- Lifecycle: `claimed → confirmed | rejected`, `claimed/confirmed → disputed → confirmed | rejected`, `confirmed → reversed` (organizer).
- Due/overdue are computed, not stored: `overdue` if due_date < today (Lagos), `due` if within 3 days, else `scheduled`.
- Rotating: one cycle per member; each member except that cycle's recipient owes the fixed amount.
- Loosening visibility notifies every member; tightening is free. Both logged.
- Changing a receiving account that members pay into alerts every member; pay screen warns for 7 days.
- Join link codes: 8 chars, no lookalikes (`[A-HJKMNP-Z2-9]`), optional scramble interval (min 15 min) and max uses. Scrambling is lazy: `get_invite_code` issues a new code when the old one has expired.
- Guests (no account) pay once via a **contribute** link: name, phone, amount, screenshot required. They get a private receipt token.
- Guest history links to an account only for a **verified** phone (`link_verified_phone`), so nobody can claim someone else's history by typing their number.

---

## 2. What exists

```
supabase/migrations/
  20261208000001_schema.sql          enums, 15 tables, constraints, append-only + balance triggers
  20261208000002_core_functions.sql  helpers, signup trigger, profile/bank, groups, schedule, invite links, membership
  20261208000003_money_functions.sql ledger posting, claim/confirm/reject, payouts, expenses, reversal, disputes, guests
supabase/tests/
  local_shim.sql   stand-in for Supabase's auth/storage schemas and roles (plain Postgres testing only)
  smoke.sql        managed-ajo flow: create, join, start, claim, confirm, guards
```

Tables: profiles, bank_accounts, contributors, groups, group_members, cycles, obligations,
transactions, attachments, ledger_accounts, ledger_entries, invite_codes, code_attempts,
disputes, audit_log, notifications. (`profiles` is the spec's `users`, keyed to `auth.users`.)

RPCs already written (all SECURITY DEFINER, check `auth.uid()` themselves):
- Profile/bank: `update_my_profile`, `link_verified_phone`, `add_bank_account`, `deactivate_bank_account`, `set_receiving_account`
- Groups: `create_group`, `update_group_details`, `update_group_visibility`, `cancel_group`, `set_payout_positions`, `start_group`
- Links/members: `get_invite_code`, `regenerate_invite_code`, `preview_invite` (anon), `join_with_code`, `request_to_join`, `set_member_status`, `update_my_membership`, `mark_notifications_read`
- Money: `get_payment_details`, `claim_payment`, `confirm_transaction`, `reject_transaction`, `record_payout`, `record_expense`, `reverse_transaction`, `raise_dispute`, `resolve_dispute`
- Guests: `guest_contribute` (service role only), `get_guest_receipt` (anon)

Error style: functions raise short snake_case messages (`not_the_receiver`, `amount_must_match`, ...).
Exception: `join_with_code` / `request_to_join` RETURN `{"error":"invalid_code"}` so the failed
attempt is kept for rate limiting (10 failures / 15 min).

---

## 3. What is left in Phase 1

### 3a. `20261208000004_read_functions.sql`
- `_obligation_state(status, obligation_id, due_date) → text`: paid | waived | claimed | disputed | overdue | due | scheduled.
- `get_group_overview(group_id) → jsonb` for the group detail screen. Pending members get only basic info.
  - `group`, `holder` (name always visible), `me` (membership, balance, paid total, next obligation, my obligations)
  - `totals` for holder groups: held_kobo, awaiting_kobo, awaiting_count, disputed_count, spent_kobo, target_kobo
  - `members`, filtered by effective visibility (manager → full):
    count = only me + holder; names = names; names_status = + current state; full = + paid/owed/balance.
    `show_anonymous` members appear as "Anonymous" to non-managers.
  - `cycles` (rotating grid): recipient (name per visibility), payout state, cells per member (names_status+; otherwise only my cell)
  - `activity` (last 50): amounts only for full visibility, own rows, expenses, or managers; expenses always visible
  - `pending_members` for the organizer
- `get_my_dashboard() → jsonb`: `saving` (groups I contribute to), `holding` (groups I hold, with held/awaiting),
  `to_pay` (my due/overdue obligations), `to_confirm` (claims where I am the receiver),
  `open_disputes`, combined `totals`, `unread_notifications`.

### 3b. `20261208000005_security.sql`
- Enable RLS on every table. Select-only policies (no write policies at all):
  - profiles: own, or members of groups I manage
  - bank_accounts: own
  - contributors: own, or payers in groups I manage
  - groups: `is_group_participant(id)`
  - group_members: own row, or `can_manage_group(group_id)`
  - cycles: `is_group_member(group_id)`
  - obligations: `can_manage_group(group_id)` or `is_my_member(member_id)`
  - transactions: manage group, or payer = `my_contributor_id()`, or `is_my_member(recipient_member_id)`, or `created_by = auth.uid()`
  - attachments / ledger_entries / disputes: visible when the parent row is visible
  - ledger_accounts: manage group, or `is_my_member(member_id)`
  - invite_codes: `is_group_organizer(group_id)`
  - audit_log: `is_group_member(group_id)`
  - notifications: own; code_attempts: none
- `revoke insert, update, delete on all tables in schema public from anon, authenticated;` and `revoke select ... from anon`.
- `revoke execute on all functions in schema public from public, anon, authenticated;` then grant back:
  anon + authenticated: `preview_invite`, `get_guest_receipt`;
  authenticated: every RPC in section 2 except `guest_contribute`, plus the RLS helpers
  (`is_group_member`, `is_group_participant`, `is_group_organizer`, `can_manage_group`, `is_my_member`, `my_contributor_id`, `_try_uuid`);
  service_role: `guest_contribute`.

### 3c. `20261208000006_storage.sql`
- Private bucket `receipts`: 5 MB limit; jpeg, png, webp, heic, heif, pdf.
- Path: `<group_id>/<user_id or 'guest'>/<file>`.
- Insert: authenticated, folder[2] = `auth.uid()`, and `is_group_member(_try_uuid(folder[1]))`.
- Select: own folder, or `can_manage_group(folder[1])`, or a visible `attachments` row with that `storage_key`
  (so a peer-to-peer payee can see the payer's screenshot). No update/delete.

### 3d. Edge function `supabase/functions/guest-contribute/index.ts`
POST multipart: code, name, phone, amount_kobo, note, anonymous, captcha_token, file.
1. Verify Cloudflare Turnstile (`TURNSTILE_SECRET_KEY`); refuse if unset unless `ALLOW_NO_CAPTCHA=true` (local only).
2. Check type/size (≤ 5 MB). 3. `preview_invite(code)` with the service role → group id, must be a valid contribute link.
4. Upload to `receipts/<group_id>/guest/<uuid>.<ext>`. 5. Call `guest_contribute`; on error delete the upload.
6. Return `{reference_code, receipt_token}`. CORS headers. Import `npm:@supabase/supabase-js@2`.

### 3e. `supabase/seed.sql`
Local-only: 4 users in `auth.users` + `auth.identities` (email provider), then call the RPCs as each
user (`set_config('request.jwt.claims', '{"sub":"<id>"}', true)`) to create one group per template.

### 3f. Tests
Extend `supabase/tests/smoke.sql`: peer-to-peer circle, group savings withdrawal, project expense,
dispute both outcomes, reversal, guest contribution, visibility per level, RLS (`set role authenticated`
and try to read/write what should be hidden).

---

## 4. Testing

With Docker + Supabase CLI (preferred):
```bash
npx supabase init          # once; keeps the existing supabase/migrations folder
npx supabase start
npx supabase db reset      # runs migrations + seed.sql
```

Without Docker, plain Postgres 15+:
```bash
createdb ajotest
psql -d ajotest -f supabase/tests/local_shim.sql
for f in supabase/migrations/*.sql; do psql -v ON_ERROR_STOP=1 -d ajotest -f "$f"; done
psql -d ajotest -f supabase/tests/smoke.sql
```

Deploying to a hosted project: `npx supabase link --project-ref <ref>` then `npx supabase db push`.

---

## 5. Phase 2+ (after the backend)

- The existing frontend in `src/` uses mock data (`src/data/mockAjo.ts`), a dark charcoal/amber theme
  and plain CSS. Phase 2 moves it to Tailwind v4 and the new design, and swaps mock data for the RPCs.
- Its types differ from the schema: `MemberRole 'admin'` → `is_organizer`; `LedgerVisibility public/private`
  → the four visibility levels; invite codes `AJO-9910-X4` → 8-char codes. `biweekly` was added to the
  schema's `frequency` enum to match the frontend.

### Design tokens
| Token | Value | Use |
| --- | --- | --- |
| background | #FFFFFF | Page |
| surface | #FAFAFA | Cards |
| border | #E5E5E5 | Dividers |
| ink | #0A0A0A | Text, primary buttons |
| ink-muted | #525252 | Secondary text |
| accent | #F97316 | Highlights, progress, active tabs, key totals |
| accent-strong | #C2410C | Orange text on white; orange buttons with white text |
| success | #16A34A | Confirmed |
| danger | #DC2626 | Overdue, rejected, disputed |
| pending | #2563EB | Claimed / awaiting |

Primary buttons black with white text. White on #F97316 fails contrast; use black text on it or white on #C2410C.
Status colours never use orange/amber. Amounts use tabular numerals.

### Build order after Phase 1
1. Core loop: sign in → create managed ajo → share join link → second user joins → claims → holder confirms → Held updates.
2. Dashboard tabs, rotation grid, balances, project progress, contribute page, guest receipt, review queue, disputes, notifications, history, invite settings.
3. Hardening: visibility tests per role, bank-change alerts, rate limits, legal review of the v1 licensing position.
