// Guest one-time contribution: the logic, with no outside imports so it can be tested with fakes.
// index.ts wires it to Supabase (service role) and Cloudflare Turnstile.
//
// POST multipart/form-data:
//   code, name, phone, amount_kobo, note?, anonymous?, captcha_token, file
// 200 { reference_code, receipt_token, group_name, status }
// 4xx/5xx { error: <snake_case code> }

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
// multipart overhead allowance on top of the file itself
const MAX_BODY_BYTES = MAX_FILE_BYTES + 64 * 1024;

export class RpcError extends Error {
  constructor(public code: string, detail?: string) {
    super(detail ?? code);
  }
}

export interface InvitePreview {
  valid: boolean;
  reason: string;
  link_type?: string;
  group?: { id: string };
}

export interface ContributeArgs {
  code: string;
  name: string;
  phone: string;
  amountKobo: number;
  attachmentPath: string;
  note: string | null;
  anonymous: boolean;
}

export interface ContributeResult {
  reference_code: string;
  receipt_token: string;
  group_name: string;
  status: string;
}

export interface Deps {
  verifyCaptcha(token: string, ip: string | null): Promise<boolean>;
  previewInvite(code: string): Promise<InvitePreview>;
  upload(path: string, bytes: Uint8Array, mime: string): Promise<void>;
  remove(path: string): Promise<void>;
  contribute(args: ContributeArgs): Promise<ContributeResult>;
  newId(): string;
  log?(msg: string, detail?: unknown): void;
}

export interface Config {
  // 'turnstile': verify every token; 'disabled': local only (ALLOW_NO_CAPTCHA=true);
  // 'misconfigured': no secret and not explicitly disabled, so refuse everything
  captcha: "turnstile" | "disabled" | "misconfigured";
  allowedOrigins: string[]; // ['*'] or exact origins
}

// ---------------------------------------------------------------------------
// File type from the bytes themselves, never from the client's claimed type
// ---------------------------------------------------------------------------
export function sniffFile(b: Uint8Array): { mime: string; ext: string } | null {
  if (b.length < 12) return null;
  const bytes = (i: number, xs: number[]) => xs.every((x, k) => b[i + k] === x);
  const ascii = (i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));

  if (bytes(0, [0xff, 0xd8, 0xff])) return { mime: "image/jpeg", ext: "jpg" };
  if (bytes(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { mime: "image/png", ext: "png" };
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) return { mime: "image/webp", ext: "webp" };
  if (ascii(0, "%PDF-")) return { mime: "application/pdf", ext: "pdf" };
  if (ascii(4, "ftyp")) {
    const brand = String.fromCharCode(...b.slice(8, 12));
    if (["heic", "heix", "heim", "heis", "hevc", "hevx"].includes(brand)) return { mime: "image/heic", ext: "heic" };
    if (["mif1", "msf1", "heif"].includes(brand)) return { mime: "image/heif", ext: "heif" };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Form parsing. The database re-checks everything; this only rejects junk early.
// ---------------------------------------------------------------------------
export interface ParsedForm {
  code: string;
  name: string;
  phone: string;
  amountKobo: number;
  note: string | null;
  anonymous: boolean;
  captchaToken: string;
  file: File;
}

export function parseForm(form: FormData): ParsedForm | { error: string } {
  const text = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" ? v.trim() : "";
  };

  const code = text("code");
  if (!code || code.length > 32) return { error: "invalid_code" };

  const name = text("name");
  if (name.length < 2 || name.length > 120) return { error: "name_required" };

  const phone = text("phone");
  if (!phone || phone.length > 20) return { error: "phone_required" };

  const amount = text("amount_kobo");
  if (!/^[1-9][0-9]{0,15}$/.test(amount) || !Number.isSafeInteger(Number(amount))) {
    return { error: "amount_must_be_positive" };
  }

  const note = text("note");
  if (note.length > 500) return { error: "note_too_long" };

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "receipt_required" };
  if (file.size > MAX_FILE_BYTES) return { error: "file_too_large" };

  return {
    code,
    name,
    phone,
    amountKobo: Number(amount),
    note: note || null,
    anonymous: ["true", "1", "on", "yes"].includes(text("anonymous").toLowerCase()),
    captchaToken: text("captcha_token"),
    file,
  };
}

// Database error messages (see guest_contribute) to HTTP statuses. Unknown ones are 500.
const CLIENT_ERRORS: Record<string, number> = {
  name_required: 400,
  phone_required: 400,
  invalid_phone: 400,
  receipt_required: 400,
  amount_must_be_positive: 400,
  amount_too_large: 400,
  amount_must_match: 400,
  amount_below_minimum: 400,
  invalid_code: 404,
  code_expired: 410,
  code_used_up: 410,
  group_not_active: 409,
  too_many_requests: 429,
};

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------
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

function clientIp(req: Request): string | null {
  return req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null;
}

export function createHandler(deps: Deps, cfg: Config): (req: Request) => Promise<Response> {
  const log = deps.log ?? ((m: string, d?: unknown) => console.error(m, d ?? ""));

  return async (req: Request): Promise<Response> => {
    const cors = corsHeaders(req, cfg);
    const json = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    const fail = (status: number, error: string) => json(status, { error });

    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method !== "POST") return fail(405, "method_not_allowed");
    if (cfg.captcha === "misconfigured") {
      log("guest-contribute: TURNSTILE_SECRET_KEY is not set; refusing all requests");
      return fail(503, "captcha_not_configured");
    }

    const length = Number(req.headers.get("content-length") ?? "0");
    if (length > MAX_BODY_BYTES) return fail(413, "file_too_large");
    if (!(req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
      return fail(415, "multipart_required");
    }

    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return fail(400, "bad_form");
    }
    const p = parseForm(form);
    if ("error" in p) return fail(p.error === "file_too_large" ? 413 : 400, p.error);

    // 1. captcha
    if (cfg.captcha === "turnstile") {
      if (!p.captchaToken) return fail(400, "captcha_required");
      let ok = false;
      try {
        ok = await deps.verifyCaptcha(p.captchaToken, clientIp(req));
      } catch (e) {
        log("guest-contribute: captcha check failed", e);
        return fail(502, "captcha_unavailable");
      }
      if (!ok) return fail(403, "captcha_failed");
    }

    // 2. file type from its bytes
    const bytes = new Uint8Array(await p.file.arrayBuffer());
    const kind = sniffFile(bytes);
    if (!kind) return fail(415, "unsupported_file_type");

    // 3. the link must be a live contribute link
    let preview: InvitePreview;
    try {
      preview = await deps.previewInvite(p.code);
    } catch (e) {
      log("guest-contribute: preview_invite failed", e);
      return fail(500, "server_error");
    }
    if (preview.link_type && preview.link_type !== "contribute") return fail(400, "wrong_link_type");
    if (!preview.valid || !preview.group?.id) {
      const reason = preview.reason === "not_found" ? "invalid_code" : preview.reason;
      return fail(reason === "invalid_code" ? 404 : 410, reason || "invalid_code");
    }

    // 4. upload under the group's guest folder
    const path = `${preview.group.id}/guest/${deps.newId()}.${kind.ext}`;
    try {
      await deps.upload(path, bytes, kind.mime);
    } catch (e) {
      log("guest-contribute: upload failed", e);
      return fail(500, "upload_failed");
    }

    // 5. record the claim; undo the upload if the database refuses it
    try {
      const r = await deps.contribute({
        code: p.code,
        name: p.name,
        phone: p.phone,
        amountKobo: p.amountKobo,
        attachmentPath: path,
        note: p.note,
        anonymous: p.anonymous,
      });
      // 6. the receipt token is the guest's only way back to their status page
      return json(200, {
        reference_code: r.reference_code,
        receipt_token: r.receipt_token,
        group_name: r.group_name,
        status: r.status,
      });
    } catch (e) {
      try {
        await deps.remove(path);
      } catch (re) {
        log("guest-contribute: could not remove orphaned upload " + path, re);
      }
      const code = e instanceof RpcError ? e.code : "server_error";
      const status = CLIENT_ERRORS[code];
      if (status) return fail(status, code);
      log("guest-contribute: guest_contribute failed", e);
      return fail(500, "server_error");
    }
  };
}
