// Minimal Paystack client: list Nigerian banks, resolve an account number to its name.
// fetch is passed in so tests run without the network. The secret key never leaves the server.
//
// Endpoints (Paystack REST API, Authorization: Bearer <secret key>):
//   GET https://api.paystack.co/bank?country=nigeria&perPage=100&use_cursor=true[&next=<cursor>]
//       -> { status, data: [{ name, code, active, is_deleted, ... }], meta: { next } }
//   GET https://api.paystack.co/bank/resolve?account_number=<10 digits>&bank_code=<code>
//       -> { status: true, data: { account_number, account_name, bank_id } }
//       -> 4xx with { status: false, message } when the account cannot be resolved
// NOTE: checked against Paystack's documented behaviour from memory; their docs site refuses automated
// fetches, so confirm once with a real test key (see HANDOFF.md).

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export class ProviderError extends Error {
  constructor(public code: "account_not_found" | "too_many_requests" | "provider_unavailable", detail?: string) {
    super(detail ?? code);
  }
}

export interface Bank {
  code: string;
  name: string;
}

const BASE = "https://api.paystack.co";
const TIMEOUT_MS = 10_000;

export function createPaystack(secretKey: string, fetchFn: FetchFn = fetch) {
  async function get(path: string): Promise<{ status: number; body: Record<string, unknown> | null }> {
    let res: Response;
    try {
      res = await fetchFn(BASE + path, {
        headers: { Authorization: `Bearer ${secretKey}`, Accept: "application/json" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e) {
      throw new ProviderError("provider_unavailable", `network: ${(e as Error).message}`);
    }
    let body: Record<string, unknown> | null = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    return { status: res.status, body };
  }

  return {
    async listBanks(): Promise<Bank[]> {
      const seen = new Map<string, Bank>();
      let cursor: string | null = null;
      for (let page = 0; page < 10; page++) {
        const q = `/bank?country=nigeria&perPage=100&use_cursor=true${cursor ? `&next=${encodeURIComponent(cursor)}` : ""}`;
        const { status, body } = await get(q);
        if (status !== 200 || !body || body.status !== true || !Array.isArray(body.data)) {
          throw new ProviderError("provider_unavailable", `list banks: http ${status}`);
        }
        for (const b of body.data as Array<Record<string, unknown>>) {
          const code = String(b.code ?? "").trim();
          const name = String(b.name ?? "").trim();
          if (!code || !name || b.active === false || b.is_deleted === true) continue;
          if (!seen.has(code)) seen.set(code, { code, name });
        }
        const next = (body.meta as Record<string, unknown> | undefined)?.next;
        if (typeof next !== "string" || !next) break;
        cursor = next;
      }
      if (seen.size === 0) throw new ProviderError("provider_unavailable", "list banks: empty");
      return [...seen.values()];
    },

    async resolveAccount(bankCode: string, accountNumber: string): Promise<string> {
      const { status, body } = await get(
        `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
      );
      if (status === 200 && body?.status === true) {
        const name = String((body.data as Record<string, unknown> | undefined)?.account_name ?? "").trim();
        if (name.length >= 2) return name;
        throw new ProviderError("account_not_found", "resolved without a name");
      }
      if (status === 429) throw new ProviderError("too_many_requests", "paystack rate limit");
      // 400/404/422: Paystack could not match that number at that bank
      if (status === 400 || status === 404 || status === 422) {
        throw new ProviderError("account_not_found", String(body?.message ?? `http ${status}`));
      }
      // 401/403 (bad or missing key), 5xx, anything else
      throw new ProviderError("provider_unavailable", `resolve: http ${status} ${String(body?.message ?? "")}`);
    },
  };
}

export type Paystack = ReturnType<typeof createPaystack>;
