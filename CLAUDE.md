# AjoPay — project notes for Claude Code

AjoPay is a shared savings ledger for Nigeria (ajo/esusu circles, money held for others,
project funds, one-off collections). In v1 the app never touches money: it records who owes
what, who paid, and who confirmed. A licensed payment rail plugs in later without schema changes.

Read `HANDOFF.md` first: it holds every product decision and the list of what is left.

## Stack
- Backend: Supabase (Postgres, row-level security, storage, auth, edge functions). Migrations in `supabase/migrations/`.
- Frontend: Vite + React + TypeScript + Tailwind v4 + Framer Motion.
  - Tailwind v4 via the `@tailwindcss/vite` plugin. NO `postcss.config.js`. NO `tailwind.config.js`
    unless custom tokens need it; tokens go in `src/index.css` under `@theme`.
  - `src/index.css` uses `@import "tailwindcss";`, not the old three `@tailwind` directives.
- Visual direction: white background, black text, orange accent (see HANDOFF.md, Design).

## Rules that must not be broken
- All money is integer kobo (`bigint` in SQL, the `Kobo` type in TS). Never floats.
- The client never writes tables directly. Every write is a SECURITY DEFINER function (RPC).
- `ledger_entries` and `audit_log` are append-only (enforced by triggers). Fix mistakes with reversals.
- Every transaction's ledger entries sum to zero (deferred constraint trigger).
- Only the receiver of money confirms it. A holder paying into their own group is `self_recorded`.
- Visibility is filtered on the server, never only in the UI.
- Never put the Supabase service role key in frontend code or commit it.

## Two sessions at once
The project is worked on by two Claude sessions sharing this folder and branch.
- **Backend session** owns `supabase/` (migrations, tests, seed, edge functions).
- **Frontend session** owns `src/`, `public/`, `index.html`, `package.json`, `package-lock.json`,
  `vite.config.js`, `tsconfig.json`, `eslint.config.js`, `.env.example`.
- Shared files (`CLAUDE.md`, `HANDOFF.md`): edit only a small section, and say so to the user.
- Never edit, delete or format files the other session owns. If you need a change there, tell the user.
- Stage only your own paths (`git add supabase/` or `git add src/ ...`). Never `git add -A` or `git add .`.
- Commit only when the user asks, and only one session at a time.
- No history rewrites (`rebase`, `commit --amend`, `reset`, force push) and no branch switching
  (`checkout`/`switch`) while both sessions are running.
- Leave the other session's uncommitted files alone: don't stash, restore or clean them.

## Working style
- Do not build or change things unless the user asks. Explain the plan, then do it.
- Show progress as you go: say which file you are on, and run tests so the user sees results.
- After changing SQL, run the migrations and the smoke test (see HANDOFF.md, Testing).
