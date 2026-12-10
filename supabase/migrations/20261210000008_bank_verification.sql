-- AjoPay: bank accounts verified with Paystack (10 Dec 2026).
--
-- The bank-accounts edge function looks an account up with Paystack (secret key stays on the server) and
-- saves it with the name Paystack returned and verified_at set. The client never supplies the name.
-- Both functions below are callable by the service role only (the edge function).
--
-- add_bank_account (typed name, never verified) is no longer callable by the app, so the only way to add
-- an account from the app is the verified path. It stays for the seed and tests (run as postgres).

-- ---------------------------------------------------------------------------
-- Lookup rate limit: Paystack lookups reveal a stranger's name from an account number, so they are capped.
-- ---------------------------------------------------------------------------
create table public.bank_lookups (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index bank_lookups_user_idx on public.bank_lookups (user_id, created_at desc);
alter table public.bank_lookups enable row level security;   -- no policies: nobody reads it from the app

-- Records one lookup, or refuses: at most 10 per 10 minutes and 50 per day per user.
create function public.note_bank_lookup(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = p_user) then raise exception 'not_authenticated'; end if;
  if (select count(*) from bank_lookups where user_id = p_user and created_at > now() - interval '10 minutes') >= 10
     or (select count(*) from bank_lookups where user_id = p_user and created_at > now() - interval '1 day') >= 50 then
    raise exception 'too_many_requests';
  end if;
  insert into bank_lookups (user_id) values (p_user);
end $$;

-- ---------------------------------------------------------------------------
-- Save an account Paystack has just confirmed. Same 5-account limit as add_bank_account.
-- Re-adding an account already on file returns it (and marks it verified if the names match).
-- ---------------------------------------------------------------------------
create function public.save_verified_bank_account(
  p_user uuid, p_bank_code text, p_bank_name text, p_account_number text, p_account_name text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_number text := regexp_replace(coalesce(p_account_number, ''), '\s', '', 'g');
  v_name text := left(trim(coalesce(p_account_name, '')), 120);
  b bank_accounts;
begin
  if not exists (select 1 from profiles where id = p_user) then raise exception 'not_authenticated'; end if;
  if v_number !~ '^[0-9]{10}$' or coalesce(p_bank_code, '') !~ '^[0-9A-Za-z]{3,10}$'
     or length(trim(coalesce(p_bank_name, ''))) < 2 or length(v_name) < 2 then
    raise exception 'invalid_input';
  end if;

  -- the same account already on file: reuse it
  select * into b from bank_accounts
  where user_id = p_user and bank_code = p_bank_code and account_number = v_number and deactivated_at is null
    and upper(account_name) = upper(v_name)
  order by created_at limit 1;
  if found then
    if b.verified_at is null then
      update bank_accounts set verified_at = now() where id = b.id returning * into b;
    end if;
  else
    if (select count(*) from bank_accounts where user_id = p_user and deactivated_at is null) >= 5 then
      raise exception 'too_many_bank_accounts';
    end if;
    insert into bank_accounts (user_id, bank_code, bank_name, account_number, account_name, verified_at)
    values (p_user, p_bank_code, left(trim(p_bank_name), 80), v_number, v_name, now())
    returning * into b;
  end if;

  return jsonb_build_object('id', b.id, 'bank_name', b.bank_name,
                            'account_number', b.account_number, 'account_name', b.account_name);
end $$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on public.bank_lookups from anon, authenticated;
revoke execute on function public.note_bank_lookup(uuid) from public, anon, authenticated;
revoke execute on function public.save_verified_bank_account(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.note_bank_lookup(uuid) to service_role;
grant execute on function public.save_verified_bank_account(uuid, text, text, text, text) to service_role;

-- close the typed-name path for the app
revoke execute on function public.add_bank_account(text, text, text, text) from authenticated;
