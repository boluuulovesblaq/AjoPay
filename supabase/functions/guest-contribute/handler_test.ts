// deno test --no-config --no-lock supabase/functions/guest-contribute/
// Runs the whole handler with fake dependencies: no network, no database.

import { type Config, createHandler, type Deps, MAX_FILE_BYTES, RpcError, sniffFile } from "./handler.ts";

function assertEquals(actual: unknown, expected: unknown, msg = "") {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${msg} expected ${e}, got ${a}`);
}

const GROUP = "0f1e2d3c-4b5a-4968-8778-695a4b3c2d1e";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0]);

function fakes(over: Partial<Deps> = {}) {
  const calls: { uploaded: string[]; removed: string[]; contributed: unknown[]; captcha: unknown[] } = {
    uploaded: [], removed: [], contributed: [], captcha: [],
  };
  const deps: Deps = {
    verifyCaptcha: (t, ip) => (calls.captcha.push([t, ip]), Promise.resolve(t === "good")),
    previewInvite: () => Promise.resolve({ valid: true, reason: "ok", link_type: "contribute", group: { id: GROUP } }),
    upload: (p) => (calls.uploaded.push(p), Promise.resolve()),
    remove: (p) => (calls.removed.push(p), Promise.resolve()),
    contribute: (a) => (calls.contributed.push(a), Promise.resolve({
      reference_code: "TX-ABCDEFGH", receipt_token: "t".repeat(64), group_name: "Ada's Wedding", status: "claimed",
    })),
    newId: () => "11111111-2222-3333-4444-555555555555",
    log: () => {},
    ...over,
  };
  return { deps, calls };
}

const turnstile: Config = { captcha: "turnstile", allowedOrigins: ["https://ajopay.ng"] };

function request(fields: Record<string, string | Blob> = {}, headers: Record<string, string> = {}) {
  const f = new FormData();
  const base: Record<string, string | Blob> = {
    code: "ABCD2345", name: "Ngozi Obi", phone: "0803 123 4567", amount_kobo: "250000",
    captcha_token: "good", file: new File([JPEG], "shot.jpg", { type: "image/jpeg" }),
  };
  for (const [k, v] of Object.entries({ ...base, ...fields })) {
    if (v !== "__omit__") f.append(k, v);
  }
  return new Request("http://localhost/guest-contribute", {
    method: "POST", body: f, headers: { origin: "https://ajopay.ng", "cf-connecting-ip": "102.89.1.1", ...headers },
  });
}

async function body(r: Response) {
  return await r.json();
}

Deno.test("happy path: uploads under the group's guest folder and returns the receipt", async () => {
  const { deps, calls } = fakes();
  const r = await createHandler(deps, turnstile)(request({ anonymous: "true", note: "for the couple" }));
  assertEquals(r.status, 200);
  assertEquals(await body(r), {
    reference_code: "TX-ABCDEFGH", receipt_token: "t".repeat(64), group_name: "Ada's Wedding", status: "claimed",
  });
  assertEquals(calls.uploaded, [`${GROUP}/guest/11111111-2222-3333-4444-555555555555.jpg`]);
  assertEquals(calls.captcha, [["good", "102.89.1.1"]]);
  assertEquals(calls.contributed, [{
    code: "ABCD2345", name: "Ngozi Obi", phone: "0803 123 4567", amountKobo: 250000,
    attachmentPath: `${GROUP}/guest/11111111-2222-3333-4444-555555555555.jpg`, note: "for the couple", anonymous: true,
  }]);
  assertEquals(calls.removed, []);
  assertEquals(r.headers.get("access-control-allow-origin"), "https://ajopay.ng");
});

Deno.test("CORS preflight, unknown origin and wrong method", async () => {
  const { deps } = fakes();
  const h = createHandler(deps, turnstile);
  const pre = await h(new Request("http://x", { method: "OPTIONS", headers: { origin: "https://ajopay.ng" } }));
  assertEquals(pre.status, 204);
  assertEquals(pre.headers.get("access-control-allow-origin"), "https://ajopay.ng");
  const evil = await h(new Request("http://x", { method: "OPTIONS", headers: { origin: "https://evil.example" } }));
  assertEquals(evil.headers.get("access-control-allow-origin"), null);
  const get = await h(new Request("http://x"));
  assertEquals(get.status, 405);
});

Deno.test("captcha: missing secret refuses everything; missing, failing and erroring tokens refused", async () => {
  const { deps, calls } = fakes();
  const r1 = await createHandler(deps, { ...turnstile, captcha: "misconfigured" })(request());
  assertEquals([r1.status, (await body(r1)).error], [503, "captcha_not_configured"]);

  const h = createHandler(deps, turnstile);
  const r2 = await h(request({ captcha_token: "__omit__" }));
  assertEquals([r2.status, (await body(r2)).error], [400, "captcha_required"]);
  const r3 = await h(request({ captcha_token: "bad" }));
  assertEquals([r3.status, (await body(r3)).error], [403, "captcha_failed"]);

  const down = fakes({ verifyCaptcha: () => Promise.reject(new Error("timeout")) });
  const r4 = await createHandler(down.deps, turnstile)(request());
  assertEquals([r4.status, (await body(r4)).error], [502, "captcha_unavailable"]);
  assertEquals(calls.uploaded.length + down.calls.uploaded.length, 0, "nothing uploaded");
});

Deno.test("captcha disabled (local only) skips verification", async () => {
  const { deps, calls } = fakes();
  const r = await createHandler(deps, { captcha: "disabled", allowedOrigins: ["*"] })(request({ captcha_token: "__omit__" }));
  assertEquals(r.status, 200);
  assertEquals(calls.captcha, []);
  assertEquals(r.headers.get("access-control-allow-origin"), "*");
});

Deno.test("form validation happens before any upload", async () => {
  const cases: [Record<string, string | Blob>, number, string][] = [
    [{ code: "__omit__" }, 400, "invalid_code"],
    [{ name: "A" }, 400, "name_required"],
    [{ phone: "" }, 400, "phone_required"],
    [{ amount_kobo: "12.50" }, 400, "amount_must_be_positive"],
    [{ amount_kobo: "-500" }, 400, "amount_must_be_positive"],
    [{ amount_kobo: "0" }, 400, "amount_must_be_positive"],
    [{ note: "x".repeat(501) }, 400, "note_too_long"],
    [{ file: "__omit__" }, 400, "receipt_required"],
    [{ file: new File([new Uint8Array(MAX_FILE_BYTES + 1)], "big.jpg") }, 413, "file_too_large"],
    [{ file: new File(["<html>hi there</html>"], "shot.jpg", { type: "image/jpeg" }) }, 415, "unsupported_file_type"],
  ];
  for (const [fields, status, error] of cases) {
    const { deps, calls } = fakes();
    const r = await createHandler(deps, turnstile)(request(fields));
    assertEquals([r.status, (await body(r)).error], [status, error], JSON.stringify(Object.keys(fields)));
    assertEquals(calls.uploaded, [], "no upload for " + error);
  }
});

Deno.test("oversized body is refused from content-length, before parsing", async () => {
  const { deps } = fakes();
  const r = await createHandler(deps, turnstile)(request({}, { "content-length": String(6 * 1024 * 1024) }));
  assertEquals([r.status, (await body(r)).error], [413, "file_too_large"]);
});

Deno.test("invite link problems", async () => {
  const cases: [Awaited<ReturnType<Deps["previewInvite"]>>, number, string][] = [
    [{ valid: false, reason: "not_found" }, 404, "invalid_code"],
    [{ valid: false, reason: "expired", link_type: "contribute", group: { id: GROUP } }, 410, "expired"],
    [{ valid: false, reason: "closed", link_type: "contribute", group: { id: GROUP } }, 410, "closed"],
    [{ valid: true, reason: "ok", link_type: "join", group: { id: GROUP } }, 400, "wrong_link_type"],
  ];
  for (const [preview, status, error] of cases) {
    const { deps, calls } = fakes({ previewInvite: () => Promise.resolve(preview) });
    const r = await createHandler(deps, turnstile)(request());
    assertEquals([r.status, (await body(r)).error], [status, error]);
    assertEquals(calls.uploaded, []);
  }
});

Deno.test("database refusal removes the upload and maps the code", async () => {
  for (const [code, status] of [["amount_must_match", 400], ["too_many_requests", 429], ["code_used_up", 410]] as const) {
    const { deps, calls } = fakes({ contribute: () => Promise.reject(new RpcError(code)) });
    const r = await createHandler(deps, turnstile)(request());
    assertEquals([r.status, (await body(r)).error], [status, code]);
    assertEquals(calls.removed, calls.uploaded, "orphan removed");
  }
  const { deps, calls } = fakes({ contribute: () => Promise.reject(new Error("connection reset")) });
  const r = await createHandler(deps, turnstile)(request());
  assertEquals([r.status, (await body(r)).error], [500, "server_error"]);
  assertEquals(calls.removed.length, 1);
});

Deno.test("sniffFile recognises the allowed types by their bytes", () => {
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
  const pad = (xs: number[]) => new Uint8Array([...xs, ...new Array(16).fill(0)]);
  assertEquals(sniffFile(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.mime, "image/png");
  assertEquals(sniffFile(pad([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP")]))?.mime, "image/webp");
  assertEquals(sniffFile(pad(ascii("%PDF-1.7")))?.mime, "application/pdf");
  assertEquals(sniffFile(pad([0, 0, 0, 0x18, ...ascii("ftypheic")]))?.ext, "heic");
  assertEquals(sniffFile(pad([0, 0, 0, 0x18, ...ascii("ftypmif1")]))?.ext, "heif");
  assertEquals(sniffFile(pad([0, 0, 0, 0x18, ...ascii("ftypisom")])), null, "mp4 is not allowed");
  assertEquals(sniffFile(pad(ascii("GIF89a"))), null, "gif is not allowed");
  assertEquals(sniffFile(new Uint8Array([0xff, 0xd8])), null, "too short");
});
