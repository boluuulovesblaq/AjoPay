// Bank accounts verified with Paystack: the request logic, with no outside imports so it can be tested with fakes.
// index.ts wires it to Supabase (service role) and the Paystack client.
//
// Contract (matches src/api/bankAccounts.ts). POST, the signed-in user's JWT, JSON body:
//   { action: 'banks' }                               -> { banks: [{ code, name }] }
//   { action: 'resolve', bank_code, account_number }  -> { account_name }
//   { action: 'save',    bank_code, account_number }  -> { id, bank_name, account_number, account_name }
//       'save' looks the account up again and stores Paystack's name with verified_at set; the client never
//       sends a name, so it cannot be faked.
// Errors: { error } with invalid_input 400, not_authenticated 401, account_not_found 404,
//   too_many_bank_accounts 409, too_many_requests 429, provider_unavailable 502/503.

import { type Bank, ProviderError } from "./paystack.ts";

export class RpcError extends Error {
  constructor(public code: string, detail?: string) {
    super(detail ?? code);
  }
}

export interface SavedAccount {
  id: string;
  bank_name: string;
  account_number: string;
  account_name: string;
}

export interface Deps {
  /** user id from the request's Authorization header, or null when not signed in */
  getUserId(authorization: string | null): Promise<string | null>;
  listBanks(): Promise<Bank[]>;
  resolveAccount(bankCode: string, accountNumber: string): Promise<string>;
  /** counts one lookup; throws RpcError('too_many_requests') past the limit */
  noteLookup(userId: string): Promise<void>;
  save(args: { userId: string; bankCode: string; bankName: string; accountNumber: string; accountName: string }): Promise<SavedAccount>;
  now(): number;
  log?(msg: string, detail?: unknown): void;
}

export interface Config {
  configured: boolean; // PAYSTACK_SECRET_KEY present
  allowedOrigins: string[];
}

const BANKS_TTL_MS = 24 * 60 * 60 * 1000;
const STATUS: Record<string, number> = {
  invalid_input: 400,
  not_authenticated: 401,
  account_not_found: 404,
  method_not_allowed: 405,
  too_many_bank_accounts: 409,
  too_many_requests: 429,
  provider_unavailable: 502,
};

function corsHeaders(req: Request, cfg: Config): Record<string, string> {
  const origin = req.headers.get("origin");
  const h: Record<string, string> = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
  if (cfg.allowedOrigins.includes("*")) h["Access-Control-Allow-Origin"] = "*";
  else if (origin && cfg.allowedOrigins.includes(origin)) h["Access-Control-Allow-Origin"] = origin;
  return h;
}

export function validAccount(bankCode: unknown, accountNumber: unknown): { bankCode: string; accountNumber: string } | null {
  if (typeof bankCode !== "string" || typeof accountNumber !== "string") return null;
  const code = bankCode.trim();
  const number = accountNumber.replace(/\s/g, "");
  if (!/^[0-9A-Za-z]{3,10}$/.test(code) || !/^[0-9]{10}$/.test(number)) return null;
  return { bankCode: code, accountNumber: number };
}

export function createHandler(deps: Deps, cfg: Config): (req: Request) => Promise<Response> {
  const log = deps.log ?? ((m: string, d?: unknown) => console.error(m, d ?? ""));
  let banksCache: { banks: Bank[]; at: number } | null = null;

  async function banks(): Promise<Bank[]> {
    if (banksCache && deps.now() - banksCache.at < BANKS_TTL_MS) return banksCache.banks;
    const list = await deps.listBanks();
    banksCache = { banks: list, at: deps.now() };
    return list;
  }

  return async (req: Request): Promise<Response> => {
    const cors = corsHeaders(req, cfg);
    const json = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
    const fail = (code: string, status = STATUS[code] ?? 500) => json(status, { error: code });

    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method !== "POST") return fail("method_not_allowed");
    if (!cfg.configured) {
      log("bank-accounts: PAYSTACK_SECRET_KEY is not set");
      return fail("provider_unavailable", 503);
    }

    let userId: string | null = null;
    try {
      userId = await deps.getUserId(req.headers.get("authorization"));
    } catch (e) {
      log("bank-accounts: auth check failed", e);
    }
    if (!userId) return fail("not_authenticated");

    let body: Record<string, unknown>;
    try {
      const parsed = await req.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fail("invalid_input");
      body = parsed as Record<string, unknown>;
    } catch {
      return fail("invalid_input");
    }

    try {
      switch (body.action) {
        case "banks":
          return json(200, { banks: await banks() });

        case "resolve": {
          const acc = validAccount(body.bank_code, body.account_number);
          if (!acc) return fail("invalid_input");
          await deps.noteLookup(userId);
          const accountName = await deps.resolveAccount(acc.bankCode, acc.accountNumber);
          return json(200, { account_name: accountName });
        }

        case "save": {
          const acc = validAccount(body.bank_code, body.account_number);
          if (!acc) return fail("invalid_input");
          const bank = (await banks()).find((b) => b.code === acc.bankCode);
          if (!bank) return fail("invalid_input");
          await deps.noteLookup(userId);
          // look it up again here: the name saved is Paystack's, never one the client sent
          const accountName = await deps.resolveAccount(acc.bankCode, acc.accountNumber);
          const saved = await deps.save({
            userId,
            bankCode: acc.bankCode,
            bankName: bank.name,
            accountNumber: acc.accountNumber,
            accountName,
          });
          return json(200, saved);
        }

        default:
          return fail("invalid_input");
      }
    } catch (e) {
      if (e instanceof ProviderError) {
        if (e.code === "provider_unavailable") log("bank-accounts: paystack", e.message);
        return fail(e.code);
      }
      if (e instanceof RpcError && STATUS[e.code]) return fail(e.code);
      log("bank-accounts: unexpected error", e);
      return fail("provider_unavailable", 500);
    }
  };
}
