/**
 * Jupiter lite-api client. Quote, token metadata (decimals) and price history.
 * All failures surface as structured JupiterError — no fabricated fallbacks.
 */

const BASE = "https://lite-api.jup.ag";
const TIMEOUT_MS = 12_000;

export class JupiterError extends Error {
  constructor(
    public code: "TIMEOUT" | "HTTP_ERROR" | "MALFORMED",
    message: string,
    public httpStatus?: number,
  ) {
    super(message);
    this.name = "JupiterError";
  }
}

export interface JupiterProvenance {
  source: "Jupiter";
  endpoint: string;
  retrievedAt: string;
}

export interface JupiterQuote {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold?: string;
  swapMode: string;
  slippageBps: number;
  priceImpactPct: string | number | null;
  routePlan: Array<{ swapInfo?: { label?: string }; percent: number }>;
  platformFee?: { feeAmount?: string; feeBps?: number } | null;
  swapUsdValue?: string | null;
}

async function jupFetch(path: string): Promise<unknown> {
  const endpoint = `${BASE}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(endpoint, { signal: controller.signal, headers: { accept: "application/json" } });
  } catch (e) {
    clearTimeout(timer);
    throw new JupiterError("TIMEOUT", `Jupiter request timed out after ${TIMEOUT_MS}ms: ${path}`);
  }
  clearTimeout(timer);
  if (!res.ok) {
    if (res.status === 429) {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        let retry: Response;
        try {
          retry = await fetch(endpoint, { signal: controller.signal, headers: { accept: "application/json" } });
        } catch {
          throw new JupiterError("TIMEOUT", `Jupiter request timed out after retries: ${path}`);
        }
        if (retry.ok) {
          try {
            return await retry.json();
          } catch {
            throw new JupiterError("MALFORMED", `Jupiter returned non-JSON body on ${path}`);
          }
        }
        if (retry.status !== 429) {
          throw new JupiterError("HTTP_ERROR", `Jupiter HTTP ${retry.status} on ${path}`, retry.status);
        }
      }
      throw new JupiterError("HTTP_ERROR", `Jupiter rate-limited (429) after retries on ${path}`, 429);
    }
    throw new JupiterError("HTTP_ERROR", `Jupiter HTTP ${res.status} on ${path}`, res.status);
  }
  try {
    return await res.json();
  } catch {
    throw new JupiterError("MALFORMED", `Jupiter returned non-JSON body on ${path}`);
  }
}

export interface QuoteResult {
  quote: JupiterQuote;
  provenance: JupiterProvenance;
}

export async function fetchQuote(params: {
  inputMint: string;
  outputMint: string;
  /** Raw (smallest-unit) input amount as an integer string. */
  amountRaw: string;
  slippageBps: number;
}): Promise<QuoteResult> {
  if (!Number.isInteger(Number(params.amountRaw)) || Number(params.amountRaw) <= 0) {
    throw new JupiterError("MALFORMED", `amountRaw must be a positive integer string, got ${params.amountRaw}`);
  }
  const path =
    `/swap/v1/quote?inputMint=${encodeURIComponent(params.inputMint)}` +
    `&outputMint=${encodeURIComponent(params.outputMint)}` +
    `&amount=${params.amountRaw}&slippageBps=${params.slippageBps}`;
  const data = (await jupFetch(path)) as Record<string, unknown>;

  const required = ["inputMint", "outputMint", "inAmount", "outAmount", "swapMode", "slippageBps"];
  const missing = required.filter((k) => data?.[k] === undefined || data?.[k] === null);
  if (missing.length > 0 || !Array.isArray(data?.routePlan)) {
    throw new JupiterError(
      "MALFORMED",
      `quote response missing fields: ${missing.join(", ")}${!Array.isArray(data?.routePlan) ? ", routePlan" : ""}`,
    );
  }

  return {
    quote: data as unknown as JupiterQuote,
    provenance: { source: "Jupiter", endpoint: `${BASE}${path}`, retrievedAt: new Date().toISOString() },
  };
}

export async function fetchTokenDecimals(mint: string): Promise<number | null> {
  const data = (await jupFetch(`/tokens/v2/search?query=${encodeURIComponent(mint)}`)) as Array<{
    id?: string;
    decimals?: number;
  }>;
  if (!Array.isArray(data) || data.length === 0) return null;
  const hit = data.find((t) => t.id === mint) ?? data[0];
  return typeof hit.decimals === "number" ? hit.decimals : null;
}

export interface PriceObservation {
  timestamp: number;
  price: number;
}

/**
 * Price series from /price/v2. Verified response shapes handled:
 *  - { prices: [[timestampMs, price], ...] }
 *  - { price: [{ blockTime, price }, ...] }
 * Anything else → null (caller reports insufficient_data).
 */
export async function fetchPriceHistory(mint: string): Promise<PriceObservation[] | null> {
  const data = (await jupFetch(`/price/v2?ids=${encodeURIComponent(mint)}`)) as Record<string, unknown>;
  const prices = data?.prices as unknown;
  if (Array.isArray(prices) && prices.length > 0) {
    if (Array.isArray(prices[0])) {
      const obs = (prices as Array<[number, number]>)
        .map(([ts, px]) => ({ timestamp: ts, price: Number(px) }))
        .filter((o) => Number.isFinite(o.timestamp) && Number.isFinite(o.price) && o.price > 0);
      return obs.length > 1 ? obs.sort((a, b) => a.timestamp - b.timestamp) : null;
    }
    if (typeof prices[0] === "object") {
      const obs = (prices as Array<{ blockTime?: number; price?: number }>)
        .map((p) => ({
          timestamp: typeof p.blockTime === "number" ? p.blockTime * 1000 : Number.NaN,
          price: typeof p.price === "number" ? p.price : Number.NaN,
        }))
        .filter((o) => Number.isFinite(o.timestamp) && Number.isFinite(o.price) && o.price > 0);
      return obs.length > 1 ? obs.sort((a, b) => a.timestamp - b.timestamp) : null;
    }
  }
  return null;
}

export interface TokenInfo {
  usdPrice: number | null;
  decimals: number | null;
  priceChange24h: number | null;
}

/**
 * Current token info from /price/v3 (verified shape:
 * { [mint]: { usdPrice, decimals, priceChange24h, ... } }).
 * /price/v2 is UA-blocked from Node runtimes (404) and is NOT used.
 */
export async function fetchTokenInfo(mint: string): Promise<TokenInfo | null> {
  const data = (await jupFetch(`/price/v3?ids=${encodeURIComponent(mint)}`)) as Record<
    string,
    { usdPrice?: number; decimals?: number; priceChange24h?: number }
  >;
  const entry = data?.[mint];
  if (!entry) return null;
  return {
    usdPrice: typeof entry.usdPrice === "number" ? entry.usdPrice : null,
    decimals: typeof entry.decimals === "number" ? entry.decimals : null,
    priceChange24h: typeof entry.priceChange24h === "number" ? entry.priceChange24h : null,
  };
}

/** Latest USD price from /price/v3, or null. */
export async function fetchPrice(mint: string): Promise<number | null> {
  return (await fetchTokenInfo(mint))?.usdPrice ?? null;
}

/** Batched prices: /price/v3 accepts comma-separated ids (up to 100). */
export async function fetchPricesBatch(mints: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const uniq = [...new Set(mints)];
  for (let i = 0; i < uniq.length; i += 100) {
    const batch = uniq.slice(i, i + 100);
    const ids = batch.join(",");
    const data = (await jupFetch(`/price/v3?ids=${encodeURIComponent(ids)}`)) as Record<
      string,
      { usdPrice?: number }
    >;
    for (const m of batch) {
      const p = data?.[m]?.usdPrice;
      if (typeof p === "number" && Number.isFinite(p)) out.set(m, p);
    }
  }
  return out;
}

export interface JupiterTokenMeta {
  id: string;
  symbol: string | null;
  name: string | null;
  icon: string | null;
  usdPrice: number | null;
}

/** Batched token metadata (symbol/name/icon/price) via /tokens/v2/search (up to 100 ids). */
export async function fetchTokensMetaBatch(mints: string[]): Promise<Map<string, JupiterTokenMeta>> {
  const out = new Map<string, JupiterTokenMeta>();
  const uniq = [...new Set(mints)];
  for (let i = 0; i < uniq.length; i += 100) {
    const batch = uniq.slice(i, i + 100);
    const ids = batch.join(",");
    const data = (await jupFetch(`/tokens/v2/search?query=${encodeURIComponent(ids)}`)) as unknown[];
    if (!Array.isArray(data)) continue;
    for (const t of data) {
      const o = t as Record<string, unknown>;
      if (typeof o?.id !== "string") continue;
      out.set(o.id, {
        id: o.id,
        symbol: typeof o.symbol === "string" ? o.symbol : null,
        name: typeof o.name === "string" ? o.name : null,
        icon: typeof o.icon === "string" ? o.icon : null,
        usdPrice: typeof o.usdPrice === "number" ? o.usdPrice : null,
      });
    }
  }
  return out;
}
