// Edge function: bank accounts verified with Paystack. Logic in handler.ts, Paystack calls in paystack.ts.
//
// Secrets (supabase secrets set ... ; locally in supabase/functions/.env, which is git-ignored):
//   PAYSTACK_SECRET_KEY  required (sk_test_... locally, sk_live_... in production). Server only.
//   ALLOWED_ORIGINS      comma-separated site origins for CORS (default '*')
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by the platform.

import { createClient } from "npm:@supabase/supabase-js@2";
import { createHandler, RpcError } from "./handler.ts";
import { createPaystack } from "./paystack.ts";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const secret = Deno.env.get("PAYSTACK_SECRET_KEY") ?? "";
const paystack = createPaystack(secret);

Deno.serve(createHandler({
  async getUserId(authorization) {
    const token = authorization?.replace(/^Bearer\s+/i, "").trim();
    if (!token) return null;
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) return null;
    return data.user.id;
  },

  listBanks: () => paystack.listBanks(),
  resolveAccount: (code, number) => paystack.resolveAccount(code, number),

  async noteLookup(userId) {
    const { error } = await db.rpc("note_bank_lookup", { p_user: userId });
    if (error) throw new RpcError(error.message);
  },

  async save(a) {
    const { data, error } = await db.rpc("save_verified_bank_account", {
      p_user: a.userId,
      p_bank_code: a.bankCode,
      p_bank_name: a.bankName,
      p_account_number: a.accountNumber,
      p_account_name: a.accountName,
    });
    if (error) throw new RpcError(error.message);
    return data;
  },

  now: () => Date.now(),
}, {
  configured: secret.length > 0,
  allowedOrigins: (Deno.env.get("ALLOWED_ORIGINS") ?? "*").split(",").map((s) => s.trim()).filter(Boolean),
}));
