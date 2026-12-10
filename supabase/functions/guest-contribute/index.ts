// Edge function: guest one-time contribution via a contribute link.
// Logic lives in handler.ts; this file only connects it to Supabase and Cloudflare Turnstile.
//
// Secrets (supabase secrets set ...):
//   TURNSTILE_SECRET_KEY  required in production
//   ALLOW_NO_CAPTCHA=true local development only: skips the captcha when no secret is set
//   ALLOWED_ORIGINS       comma-separated site origins for CORS (default '*')
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by the platform.

import { createClient } from "npm:@supabase/supabase-js@2";
import { type Config, createHandler, RpcError } from "./handler.ts";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY") ?? "";

const config: Config = {
  captcha: turnstileSecret
    ? "turnstile"
    : Deno.env.get("ALLOW_NO_CAPTCHA") === "true"
    ? "disabled"
    : "misconfigured",
  allowedOrigins: (Deno.env.get("ALLOWED_ORIGINS") ?? "*").split(",").map((s) => s.trim()).filter(Boolean),
};

Deno.serve(createHandler({
  async verifyCaptcha(token, ip) {
    const body = new FormData();
    body.append("secret", turnstileSecret);
    body.append("response", token);
    if (ip) body.append("remoteip", ip);
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    if (!r.ok) throw new Error(`turnstile http ${r.status}`);
    const j = await r.json();
    return j.success === true;
  },

  async previewInvite(code) {
    const { data, error } = await db.rpc("preview_invite", { p_code: code });
    if (error) throw new RpcError("server_error", error.message);
    return data;
  },

  async upload(path, bytes, mime) {
    const { error } = await db.storage.from("receipts").upload(path, bytes, { contentType: mime, upsert: false });
    if (error) throw error;
  },

  async remove(path) {
    const { error } = await db.storage.from("receipts").remove([path]);
    if (error) throw error;
  },

  async contribute(a) {
    const { data, error } = await db.rpc("guest_contribute", {
      p_code: a.code,
      p_name: a.name,
      p_phone: a.phone,
      p_amount_kobo: a.amountKobo,
      p_attachment_path: a.attachmentPath,
      p_note: a.note,
      p_is_anonymous: a.anonymous,
    });
    // the database raises short snake_case codes (see guest_contribute)
    if (error) throw new RpcError(error.message, error.details ?? undefined);
    return data;
  },

  newId: () => crypto.randomUUID(),
}, config));
