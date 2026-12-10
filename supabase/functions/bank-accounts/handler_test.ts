import { assertEquals } from "jsr:@std/assert@1";
import { createHandler, type Deps, RpcError } from "./handler.ts";
import { createPaystack, ProviderError } from "./paystack.ts";

const BANKS = [{ code: "058", name: "GTBank" }, { code: "50515", name: "Moniepoint" }];

function setup(over: Partial<Deps> = {}, configured = true) {
  const calls = { listBanks: 0, resolve: 0, lookups: 0, saved: [] as unknown[] };
  const deps: Deps = {
    getUserId: async (a) => (a === "Bearer good" ? "user-1" : null),
    listBanks: async () => (calls.listBanks++, BANKS),
    resolveAccount: async (_c, n) => {
      calls.resolve++;
      if (n === "0000000000") throw new ProviderError("account_not_found");
      return "BOLU ADE";
    },
    noteLookup: async () => {
      calls.lookups++;
      if (calls.lookups > 3) throw new RpcError("too_many_requests");
    },
    save: async (a) => {
      calls.saved.push(a);
      return { id: "b1", bank_name: a.bankName, account_number: a.accountNumber, account_name: a.accountName };
    },
    now: () => 0,
    log: () => {},
    ...over,
  };
  const handle = createHandler(deps, { configured, allowedOrigins: ["*"] });
  const post = (body: unknown, auth = "Bearer good") =>
    handle(new Request("http://x/bank-accounts", {
      method: "POST",
      headers: { authorization: auth, "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }));
  return { handle, post, calls };
}

Deno.test("banks: listed and cached", async () => {
  const { post, calls } = setup();
  const r = await post({ action: "banks" });
  assertEquals(r.status, 200);
  assertEquals((await r.json()).banks, BANKS);
  await post({ action: "banks" });
  assertEquals(calls.listBanks, 1);
});

Deno.test("resolve: returns Paystack's name and counts the lookup", async () => {
  const { post, calls } = setup();
  const r = await post({ action: "resolve", bank_code: "058", account_number: "0123456789" });
  assertEquals(r.status, 200);
  assertEquals(await r.json(), { account_name: "BOLU ADE" });
  assertEquals(calls.lookups, 1);
});

Deno.test("resolve: bad input never reaches Paystack", async () => {
  const { post, calls } = setup();
  for (const b of [
    { action: "resolve", bank_code: "058", account_number: "12345" },
    { action: "resolve", bank_code: "058", account_number: "01234567ab" },
    { action: "resolve", bank_code: "", account_number: "0123456789" },
    { action: "resolve", bank_code: 58, account_number: "0123456789" },
    { action: "nope" },
    "not json",
    [1, 2],
  ]) {
    const r = await post(b);
    assertEquals(r.status, 400);
    assertEquals(await r.json(), { error: "invalid_input" });
  }
  assertEquals(calls.resolve, 0);
});

Deno.test("resolve: unknown account -> 404 account_not_found", async () => {
  const { post } = setup();
  const r = await post({ action: "resolve", bank_code: "058", account_number: "0000000000" });
  assertEquals(r.status, 404);
  assertEquals(await r.json(), { error: "account_not_found" });
});

Deno.test("resolve: rate limited -> 429 and Paystack not called", async () => {
  const { post, calls } = setup();
  for (let i = 0; i < 3; i++) await post({ action: "resolve", bank_code: "058", account_number: "0123456789" });
  const r = await post({ action: "resolve", bank_code: "058", account_number: "0123456789" });
  assertEquals(r.status, 429);
  assertEquals(await r.json(), { error: "too_many_requests" });
  assertEquals(calls.resolve, 3);
});

Deno.test("save: name comes from Paystack, never from the client", async () => {
  const { post, calls } = setup();
  const r = await post({ action: "save", bank_code: "058", account_number: "0123456789", account_name: "FAKE NAME" });
  assertEquals(r.status, 200);
  assertEquals(await r.json(), { id: "b1", bank_name: "GTBank", account_number: "0123456789", account_name: "BOLU ADE" });
  assertEquals(calls.saved, [{ userId: "user-1", bankCode: "058", bankName: "GTBank", accountNumber: "0123456789", accountName: "BOLU ADE" }]);
});

Deno.test("save: unknown bank code -> invalid_input; 6th account -> 409", async () => {
  const { post } = setup({ save: () => Promise.reject(new RpcError("too_many_bank_accounts")) });
  assertEquals((await post({ action: "save", bank_code: "999", account_number: "0123456789" })).status, 400);
  const r = await post({ action: "save", bank_code: "058", account_number: "0123456789" });
  assertEquals(r.status, 409);
  assertEquals(await r.json(), { error: "too_many_bank_accounts" });
});

Deno.test("auth, method, CORS and missing key", async () => {
  const { post, handle } = setup();
  assertEquals((await post({ action: "banks" }, "Bearer bad")).status, 401);
  assertEquals((await post({ action: "banks" }, "")).status, 401);
  assertEquals((await handle(new Request("http://x", { method: "GET" }))).status, 405);
  const pre = await handle(new Request("http://x", { method: "OPTIONS", headers: { origin: "http://localhost:5173" } }));
  assertEquals(pre.status, 204);
  assertEquals(pre.headers.get("access-control-allow-origin"), "*");
  const off = setup({}, false);
  const r = await off.post({ action: "banks" });
  assertEquals(r.status, 503);
  assertEquals(await r.json(), { error: "provider_unavailable" });
});

Deno.test("unexpected errors are not leaked", async () => {
  const { post } = setup({ resolveAccount: () => Promise.reject(new Error("secret internals")) });
  const r = await post({ action: "resolve", bank_code: "058", account_number: "0123456789" });
  assertEquals(r.status, 500);
  assertEquals(await r.json(), { error: "provider_unavailable" });
});

// ---- Paystack client against a fake fetch ----

function fakeFetch(routes: (url: string) => { status: number; body: unknown }) {
  const seen: { url: string; auth: string | null }[] = [];
  const fn = (url: string, init?: RequestInit) => {
    seen.push({ url, auth: new Headers(init?.headers).get("authorization") });
    const { status, body } = routes(url);
    return Promise.resolve(new Response(JSON.stringify(body), { status }));
  };
  return { fn, seen };
}

Deno.test("paystack: resolve sends the key and maps answers", async () => {
  const { fn, seen } = fakeFetch((url) =>
    url.includes("0123456789")
      ? { status: 200, body: { status: true, data: { account_name: "BOLU ADE", account_number: "0123456789" } } }
      : url.includes("1111111111")
      ? { status: 429, body: { status: false } }
      : url.includes("2222222222")
      ? { status: 401, body: { status: false, message: "Invalid key" } }
      : { status: 422, body: { status: false, message: "Could not resolve account name" } }
  );
  const p = createPaystack("sk_test_x", fn);
  assertEquals(await p.resolveAccount("058", "0123456789"), "BOLU ADE");
  assertEquals(seen[0].url, "https://api.paystack.co/bank/resolve?account_number=0123456789&bank_code=058");
  assertEquals(seen[0].auth, "Bearer sk_test_x");
  const code = (n: string) => p.resolveAccount("058", n).then(() => "ok", (e) => (e as ProviderError).code);
  assertEquals(await code("0000000000"), "account_not_found");
  assertEquals(await code("1111111111"), "too_many_requests");
  assertEquals(await code("2222222222"), "provider_unavailable");
});

Deno.test("paystack: banks follow the cursor, skip inactive and duplicates", async () => {
  const { fn, seen } = fakeFetch((url) =>
    url.includes("next=")
      ? { status: 200, body: { status: true, data: [{ code: "50515", name: "Moniepoint", active: true }, { code: "058", name: "GTBank dup" }], meta: { next: null } } }
      : { status: 200, body: { status: true, data: [{ code: "058", name: "GTBank", active: true }, { code: "999", name: "Gone", active: false }], meta: { next: "abc" } } }
  );
  const banks = await createPaystack("k", fn).listBanks();
  assertEquals(banks, [{ code: "058", name: "GTBank" }, { code: "50515", name: "Moniepoint" }]);
  assertEquals(seen.length, 2);
  assertEquals(seen[0].url.startsWith("https://api.paystack.co/bank?country=nigeria"), true);
});

Deno.test("paystack: network failure -> provider_unavailable", async () => {
  const p = createPaystack("k", () => Promise.reject(new TypeError("offline")));
  const code = await p.resolveAccount("058", "0123456789").then(() => "ok", (e) => (e as ProviderError).code);
  assertEquals(code, "provider_unavailable");
});
