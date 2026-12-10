# AjoPay — handoff (8 Dec 2026)

Phase 1 (Supabase backend) is complete (10 Dec 2026). Nine migrations are written and pass a smoke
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
  20261208000004_read_functions.sql  get_group_overview, get_my_dashboard and their visibility-filtering helpers
  20261208000005_security.sql        RLS select policies on every table, revoked writes, function grants
  20261208000006_storage.sql         private receipts bucket and its upload/read policies
  20261210000007_shortfall_guard.sql guarded shortfalls on reversals (see 3f)
  20261210000008_bank_verification.sql bank accounts verified with Paystack (see 3g)
  20261210000009_hide_amounts.sql    "Hide amounts" enforced on the server (see 3h)
supabase/tests/
  local_shim.sql   stand-in for Supabase's auth/storage schemas and roles (plain Postgres testing only)
  smoke.sql        managed-ajo flow: create, join, start, claim, confirm, guards; overview/dashboard per
                   visibility level (count, names, names_status), anonymous members, outsider refused
```

Tables: profiles, bank_accounts, contributors, groups, group_members, cycles, obligations,
transactions, attachments, ledger_accounts, ledger_entries, invite_codes, code_attempts,
disputes, audit_log, notifications. (`profiles` is the spec's `users`, keyed to `auth.users`.)

RPCs already written (all SECURITY DEFINER, check `auth.uid()` themselves):
- Profile/bank: `update_my_profile`, `link_verified_phone`, `add_bank_account` (seed/tests only since 000008, see 3g), `deactivate_bank_account`, `set_receiving_account`
- Groups: `create_group`, `update_group_details`, `update_group_visibility`, `cancel_group`, `set_payout_positions`, `start_group`
- Links/members: `get_invite_code`, `regenerate_invite_code`, `preview_invite` (anon), `join_with_code`, `request_to_join`, `set_member_status`, `update_my_membership`, `mark_notifications_read`
- Money: `get_payment_details`, `claim_payment`, `confirm_transaction`, `reject_transaction`, `record_payout`, `record_expense`, `reverse_transaction`, `raise_dispute`, `resolve_dispute`
- Guests: `guest_contribute` (service role only), `get_guest_receipt` (anon)
- Reads: `get_group_overview`, `get_my_dashboard`

Error style: functions raise short snake_case messages (`not_the_receiver`, `amount_must_match`, ...).
Exception: `join_with_code` / `request_to_join` RETURN `{"error":"invalid_code"}` so the failed
attempt is kept for rate limiting (10 failures / 15 min).

---

## 3. What is left in Phase 1

### 3a. `20261208000004_read_functions.sql` — DONE (8 Dec 2026)
Written as specified. Rules the spec left open, now settled (also in the file header):
- `owed_kobo` = open obligations whose state is due/overdue; a claimed obligation counts in `claimed_kobo`, not owed.
- Member state = most urgent obligation: overdue > disputed > due > claimed > scheduled; all settled = `up_to_date`;
  groups without a schedule use `claimed | contributed | none`.
- Activity for non-managers: own rows and expenses always; other people's rows only at names_status+ and only
  when confirmed or reversed (so a rejected claim is never shown to peers); amounts only at full.
- Holder and organizer names are never anonymised. The receiver of a claim sees the payer's real name in
  `to_confirm` (they must match it to their bank statement), with an `is_anonymous` flag.
- Rotating payout state: holder groups `received | sent | disputed | pending | upcoming` (from payout txns to the
  cycle's recipient); peer-to-peer `received` (all obligations paid) `| collecting | upcoming`.
- Internal helpers (do NOT grant to clients): `_obligation_state`, `_display_name`, `_member_numbers`,
  `_member_state`, `_obligation_json`, `_next_obligation`, `_group_totals`.
- In 3b grant `get_group_overview` and `get_my_dashboard` to authenticated.

### 3b. `20261208000005_security.sql` — DONE (8 Dec 2026)
Written as specified: RLS on all 16 tables, select-only policies, no write policies; anon reads no table.
Function grants: anon + authenticated `preview_invite`, `get_guest_receipt`; authenticated every RPC in
section 2 (including `get_group_overview`, `get_my_dashboard`) plus the RLS helpers and `_try_uuid`;
service_role `guest_contribute` and `preview_invite`. Every other function (`_post_ledger`, `_notify`, ...) is
callable by no client.
- Default privileges are also revoked, so tables/functions added by LATER migrations get no client access:
  each new migration must enable RLS, add policies and grant execute explicitly.
- Smoke test checks this as the real `authenticated` and `anon` roles (member, manager, outsider, anon):
  row counts per table, 8 direct writes/internal calls refused with `insufficient_privilege`.

### 3c. `20261208000006_storage.sql` — DONE (8 Dec 2026)
Written as specified: private bucket `receipts` (5 MB; jpeg, png, webp, heic, heif, pdf), insert and select
policies only. Insert also requires exactly `<group>/<me>/<file>` (no deeper folders).
- Size/type limits are enforced by the Storage API from the bucket row, not by Postgres: the plain-Postgres
  smoke test cannot check them; test an oversize upload once on `supabase start`.
- Smoke test covers: upload to own folder + claim with it, refused uploads (other's folder, wrong depth,
  group not joined, non-uuid group), update/delete change nothing, visibility for payer / other member /
  holder / outsider. NOT yet covered: the peer-to-peer payee seeing the payer's screenshot via `attachments`
  (needs the direct circle planned in 3f).

### 3d. Edge function `supabase/functions/guest-contribute/` — DONE (8 Dec 2026)
Written as specified. Files: `handler.ts` (all logic, no imports), `index.ts` (wires supabase-js service role +
Turnstile), `handler_test.ts` (9 tests with fakes: `deno test --no-config --no-lock supabase/functions/guest-contribute/`).
- File type is decided from the file's bytes (jpeg/png/webp/pdf/heic/heif), never the client's claimed type;
  the upload uses the sniffed type and extension.
- Response `{reference_code, receipt_token, group_name, status}`; errors `{error: <snake_case>}` with statuses
  (400 form, 403 captcha_failed, 404 invalid_code, 410 expired/closed/used_up, 413, 415, 429 too_many_requests,
  503 captcha_not_configured when TURNSTILE_SECRET_KEY is missing and ALLOW_NO_CAPTCHA is not `true`).
- Secrets: `TURNSTILE_SECRET_KEY`, optional `ALLOWED_ORIGINS` (comma list, default `*`; set it in production),
  `ALLOW_NO_CAPTCHA=true` local only.
- Frontend calls it with `supabase.functions.invoke('guest-contribute', { body: formData })`, which sends the
  anon key, so the default JWT check passes.
- NOT yet verified: `index.ts` is not type-checked or run (needs the npm package and `supabase functions serve`);
  the real Storage upload + `guest_contribute` path end to end (planned in 3f / first `supabase start`).

### 3e. `supabase/seed.sql` — DONE (8 Dec 2026)
Local only. Users (password `ajopay-local-1`): bolu@, tunde@, amaka@, chidi@ `ajopay.test`. Groups built through the
RPCs, one per template, each mid-flow: Office Esusu (p2p, schedule shifted 8 days back so cycle 2 is overdue,
a claim for Bolu to confirm), Lagos Devs Pool (Tunde holds, claim for Tunde), Ileya Savings (Amaka holds,
withdrawal for Chidi to confirm, open dispute), Church Roof Fund (Chidi holds, anonymous claim), Ada's Wedding Gift
(approval required, Tunde pending). Every user's dashboard has something in it.
- No expense or guest payment is seeded: both need a real file in Storage.
- `tests/local_shim.sql` gained pgcrypto in an `extensions` schema and the auth.users token columns so the seed
  also runs on plain Postgres.

### 3f. Tests — DONE (10 Dec 2026)
`supabase/tests/flows.sql` (new, self-contained, run on its own fresh database): p2p circle run to the end
(payee = cycle recipient, payee sees the payer's screenshot via `attachments`, only the payee confirms, everyone
nets to zero), savings deposits + reversal that re-opens the obligation + withdrawal, project expenses (receipt
required, never more than held, visible to members), guest contribution end to end (receipt page as anon,
confirm, wrong link type, bad phone, bad path, 5-per-hour limit), disputes with all three outcomes, and
whole-ledger invariants. Visibility per level and RLS are in `smoke.sql`.

**Shortfall guards — DECIDED and built (10 Dec 2026), migration `20261210000007_shortfall_guard.sql`.**
Reversing or rejecting an already-confirmed payment after its money was spent is ALLOWED (the record must stay
true) but guarded:
1. Only through a dispute: `reverse_transaction` refuses with `shortfall_needs_dispute` (detail = amount);
   `raise_dispute` now also notifies the payer and receiver, not only managers.
2. Organizer accepts the exact amount: `get_reversal_shortfall(transaction_id)` (organizer only) shows it, then
   `resolve_dispute(dispute_id, 'rejected', resolution, p_accept_shortfall_kobo)`; wrong/missing amount ->
   `shortfall_not_accepted` (detail = amount).
3. Every member gets `group.shortfall`; audit log `shortfall.created` with the amount.
4. No payouts, withdrawals or expenses while short (`insufficient_recorded_balance`).
5. Totals: `held_kobo` is never negative; new `shortfall_kobo` in group totals and dashboard holding cards;
   clears itself as confirmed money comes in.
Frontend impact: `resolve_dispute` now has a 4th optional argument and returns
`{dispute_id, outcome, shortfall_kobo}` (was void); new error codes above; new `shortfall_kobo` field.
Tested in `flows.sql` section E; applied to local Supabase with `npx supabase migration up`.

---

### 3g. Paystack bank verification — DONE (10 Dec 2026)
Edge function `supabase/functions/bank-accounts/` + migration `20261210000008_bank_verification.sql`.
- Contract (as `src/api/bankAccounts.ts` expects), POST with the user's JWT:
  `{action:'banks'}` -> `{banks:[{code,name}]}` (Paystack list, cached 24h);
  `{action:'resolve', bank_code, account_number}` -> `{account_name}`;
  `{action:'save', bank_code, account_number}` -> `{id, bank_name, account_number, account_name}`.
  `save` looks the account up again on the server and stores Paystack's name with `verified_at`; a name sent
  by the client is ignored. Errors `{error}`: invalid_input 400, not_authenticated 401, account_not_found 404,
  too_many_bank_accounts 409, too_many_requests 429, provider_unavailable 502/503.
- Lookup limit per user: 10 per 10 minutes, 50 per day (`bank_lookups`, `note_bank_lookup`), because a lookup
  reveals a stranger's name from an account number.
- `save_verified_bank_account` and `note_bank_lookup` are service-role only. `add_bank_account` (typed name) is
  no longer callable by the app: the only way to add an account is the verified path.
- Files: `paystack.ts` (client; fetch injected), `handler.ts` (logic), `index.ts` (wiring),
  `handler_test.ts` (12 tests: `deno test --no-config --no-lock supabase/functions/bank-accounts/`).
- Secrets: `PAYSTACK_SECRET_KEY` (required; without it the function answers 503 provider_unavailable),
  `ALLOWED_ORIGINS` (default `*`). Locally put them in `supabase/functions/.env` (git-ignored); in production
  `npx supabase secrets set PAYSTACK_SECRET_KEY=...`. Never in `src/` or `.env.local`.
- NOT yet checked against the live Paystack API (their docs site blocks automated reads; endpoints are
  `GET /bank?country=nigeria` and `GET /bank/resolve`). First run with a test key: confirm a known account
  resolves and a wrong number gives account_not_found. Paystack test mode limits how many resolves you can do.

### 3h. Hide amounts on the server — DONE (10 Dec 2026), `20261210000009_hide_amounts.sql`
Decision (10 Dec 2026): the eye button is a saved per-user setting, and the server leaves amounts out of the
response, not only the screen. Real amounts stay where the person is acting (they need the exact figure).
- `profiles.hide_amounts` (default false); change it with `set_hide_amounts(p_hidden boolean) -> boolean`.
- While on, `get_my_dashboard` and `get_group_overview` return null for every `*_kobo` field and carry
  `amounts_hidden: true` (always present, false otherwise). Kept: dashboard `to_pay`, `to_confirm`,
  `open_disputes`; overview activity items waiting for this person to confirm. `get_payment_details` unchanged.
- Privacy from onlookers, not access control: a person can still read their own rows through RLS. Who may see
  others' numbers is still group visibility.
- Frontend impact: amount fields can be null; read the setting from `profiles.hide_amounts` instead of
  localStorage; after toggling, refetch dashboard/overview.

## 4. Testing

With Docker + Supabase CLI (preferred):
```bash
npx supabase init          # once; keeps the existing supabase/migrations folder
npx supabase start
npx supabase db reset      # runs migrations + seed.sql
```
CLI 3.x writes `supabase/config.jsonc`. On this 8 GB laptop the full stack timed out and the CLI tore it down,
so realtime and analytics (logflare + vector) are switched off in `config.jsonc`; start with
`npx supabase start --ignore-health-check` (first boot is slow; a late-healthy service no longer kills the stack).
Verified 8 Dec 2026 on Postgres 17: all migrations + seed apply, email sign-in works for the seed users,
`get_my_dashboard` over the REST API returns their data, direct table writes get 403 and anon reads 401.

Without Docker, plain Postgres 15+:
```bash
createdb ajotest
psql -d ajotest -f supabase/tests/local_shim.sql
for f in supabase/migrations/*.sql; do psql -v ON_ERROR_STOP=1 -d ajotest -f "$f"; done
psql -d ajotest -f supabase/tests/smoke.sql
# flow tests: their own fresh database (shim + migrations)
psql -v ON_ERROR_STOP=1 -d ajoflow -f supabase/tests/flows.sql
# seed: use a SECOND fresh database (shim + migrations), not the smoke-test one
psql -v ON_ERROR_STOP=1 -d ajoseed -f supabase/seed.sql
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
