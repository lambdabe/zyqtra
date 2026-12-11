/**
 * CoinGecko Pro API provider.
 *
 * Contract:
 *  - Every fetch: 10s AbortController timeout, retry up to 2 times on HTTP 429
 *    (1s then 2s backoff), Zod-validated response, normalized typed shapes.
 *  - Every payload carries provenance:
 *      { source, endpoint, retrievedAt, dataTimestamp?, currency, isStale, }
 *  - Never fabricates numbers: upstream failure / validation failure returns
 *    `{ data: null, error: { status, reason } }`.
 *  - In-memory cache with per-category TTL:
 *      global 60s | markets 60s | coin detail 120s | market_chart 300s | search 600s
 */
import { z } from "zod";

// ---------------------------------------------------------------------------
// Provenance + result shapes
// ---------------------------------------------------------------------------

export type Provenance = {
  source: string;
  endpoint: string;
  retrievedAt: string; // ISO
  dataTimestamp?: string; // ISO, when the upstream data itself is stamped
  currency: string;
  isStale: boolean; // true when older than the category TTL
};

export type ProviderError = {
  status: number; // HTTP status of upstream call (0 = network/unknown)
  reason: string; // machine-readable reason code
};

export type ProviderResult<T> = {
  data: T | null;
  provenance: Provenance | null;
  error: ProviderError | null;
};

function ok<T>(
  data: T,
  provenance: Provenance,
): ProviderResult<T> {
  return { data, provenance, error: null };
}

function fail<T>(status: number, reason: string, endpoint: string, currency: string): ProviderResult<T> {
  return {
    data: null,
    provenance: {
      source: "CoinGecko Pro",
      endpoint,
      retrievedAt: new Date().toISOString(),
      currency,
      isStale: false,
    },
    error: { status, reason },
  };
}

// ---------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------

export type CacheCategory =
  | "global"
  | "markets"
  | "coin_detail"
  | "market_chart"
  | "search";

const TTL_MS: Record<CacheCategory, number> = {
  global: 60_000,
  markets: 60_000,
  coin_detail: 120_000,
  market_chart: 300_000,
  search: 600_000,
};

type CacheEntry = { value: unknown; cachedAt: number };
const cache = new Map<string, CacheEntry>();

export function clearProviderCache(): void {
  cache.clear();
}

function cacheGet(key: string, category: CacheCategory): CacheEntry | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.cachedAt > TTL_MS[category]) {
    cache.delete(key);
    return null;
  }
  return hit;
}

function cacheSet(key: string, value: unknown): void {
  cache.set(key, { value, cachedAt: Date.now() });
}

function isStale(cachedAt: number, category: CacheCategory): boolean {
  return Date.now() - cachedAt > TTL_MS[category];
}

// ---------------------------------------------------------------------------
// HTTP layer
// ---------------------------------------------------------------------------

const BASE_URL = "https://pro-api.coingecko.com/api/v3";
const TIMEOUT_MS = 10_000;
const MAX_RETRIES_ON_429 = 2;

function apiKey(): string | null {
  const key = process.env.COINGECKO_API_KEY;
  return key && key.length > 0 ? key : null;
}

class ProviderHttpError extends Error {
  status: number;
  reason: string;
  constructor(status: number, reason: string) {
    super(`CoinGecko ${status}: ${reason}`);
    this.status = status;
    this.reason = reason;
  }
}

async function fetchJson(
  endpoint: string,
  params: Record<string, string>,
): Promise<unknown> {
  const url = new URL(`${BASE_URL}${endpoint}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const headers: Record<string, string> = { accept: "application/json" };
  const key = apiKey();
  if (key) headers["x-cg-pro-api-key"] = key;

  let lastStatus = 0;
  let lastReason = "unknown";

  for (let attempt = 0; attempt <= MAX_RETRIES_ON_429; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url.toString(), {
        headers,
        signal: controller.signal,
        cache: "no-store",
      });
      if (res.status === 429 && attempt < MAX_RETRIES_ON_429) {
        lastStatus = 429;
        lastReason = "rate_limited";
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
        continue;
      }
      if (!res.ok) {
        lastStatus = res.status;
        lastReason =
          res.status === 401 || res.status === 403
            ? "auth_failed"
            : res.status === 429
              ? "rate_limited"
              : res.status === 404
                ? "not_found"
                : res.status >= 500
                  ? "upstream_error"
                  : "http_error";
        throw new ProviderHttpError(lastStatus, lastReason);
      }
      return (await res.json()) as unknown;
    } catch (err) {
      if (err instanceof ProviderHttpError) throw err;
      // AbortError => timeout; TypeError => network failure
      const msg = err instanceof Error ? err.message : String(err);
      const timedOut = msg.includes("aborted") || msg.includes("AbortError");
      lastStatus = 0;
      lastReason = timedOut ? "timeout" : "network_error";
      throw new ProviderHttpError(0, lastReason);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new ProviderHttpError(lastStatus, lastReason);
}

// ---------------------------------------------------------------------------
// Zod schemas (upstream response validation)
// ---------------------------------------------------------------------------

const globalSchema = z.object({
  data: z.object({
    total_market_cap: z.record(z.string(), z.number()),
    total_volume: z.record(z.string(), z.number()),
    market_cap_change_percentage_24h_usd: z.number(),
    market_cap_percentage: z.record(z.string(), z.number()),
    active_cryptocurrencies: z.number(),
    markets: z.number(),
  }),
});

const marketCoinSchema = z.object({
  id: z.string(),
  symbol: z.string(),
  name: z.string(),
  image: z.string(),
  current_price: z.number().nullable(),
  market_cap: z.number().nullable(),
  market_cap_rank: z.number().nullable(),
  total_volume: z.number().nullable(),
  price_change_percentage_24h: z.number().nullable(),
  sparkline_in_7d: z
    .object({ price: z.array(z.number()) })
    .optional(),
  last_updated: z.string().optional(),
});

const marketsSchema = z.array(marketCoinSchema);

const coinSchema = z.object({
  id: z.string(),
  symbol: z.string(),
  name: z.string(),
  image: z.object({ large: z.string() }).optional(),
  description: z.object({ en: z.string() }).optional(),
  market_data: z.object({
    current_price: z.record(z.string(), z.number()).optional(),
    market_cap: z.record(z.string(), z.number()).optional(),
    total_volume: z.record(z.string(), z.number()).optional(),
    market_cap_rank: z.number().nullable().optional(),
    price_change_percentage_24h: z.number().nullable().optional(),
    price_change_percentage_7d: z.number().nullable().optional(),
    price_change_percentage_30d: z.number().nullable().optional(),
    high_24h: z.record(z.string(), z.number()).nullable().optional(),
    low_24h: z.record(z.string(), z.number()).nullable().optional(),
    ath: z.record(z.string(), z.number()).nullable().optional(),
    ath_change_percentage: z.record(z.string(), z.number()).nullable().optional(),
    atl: z.record(z.string(), z.number()).nullable().optional(),
    circulating_supply: z.number().nullable().optional(),
    total_supply: z.number().nullable().optional(),
    last_updated: z.string().optional(),
  }),
});

const chartSchema = z.object({
  prices: z.array(z.tuple([z.number(), z.number()])),
  total_volumes: z.array(z.tuple([z.number(), z.number()])).optional(),
});

const searchSchema = z.object({
  coins: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      symbol: z.string(),
      market_cap_rank: z.number().nullable().optional(),
      thumb: z.string().optional(),
      large: z.string().optional(),
    }),
  ),
});

// ---------------------------------------------------------------------------
// Normalized typed shapes
// ---------------------------------------------------------------------------

export type GlobalMarketData = {
  totalMarketCapUsd: number;
  totalVolumeUsd: number;
  marketCapChange24hPct: number;
  btcDominancePct: number;
  ethDominancePct: number;
  activeCryptocurrencies: number;
  markets: number;
};

export type MarketCoin = {
  id: string;
  symbol: string;
  name: string;
  image: string;
  currentPrice: number | null;
  marketCap: number | null;
  marketCapRank: number | null;
  totalVolume: number | null;
  priceChange24hPct: number | null;
  sparkline7d: number[] | null;
  lastUpdated: string | null;
};

export type CoinDetail = {
  id: string;
  symbol: string;
  name: string;
  imageLarge: string | null;
  descriptionEn: string | null;
  currentPriceUsd: number | null;
  marketCapUsd: number | null;
  marketCapRank: number | null;
  totalVolumeUsd: number | null;
  priceChangePct: { h24: number | null; d7: number | null; d30: number | null };
  high24hUsd: number | null;
  low24hUsd: number | null;
  athUsd: number | null;
  athChangePct: number | null;
  atlUsd: number | null;
  circulatingSupply: number | null;
  totalSupply: number | null;
  lastUpdated: string | null;
};

export type ChartPoint = { timestamp: number; price: number };
export type ChartSeries = { prices: ChartPoint[]; volumes: { timestamp: number; volume: number }[] };

export type SearchResult = {
  id: string;
  name: string;
  symbol: string;
  marketCapRank: number | null;
  thumb: string | null;
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

function provenanceFor(
  endpoint: string,
  currency: string,
  category: CacheCategory,
  cachedAt: number,
  dataTimestamp?: string,
): Provenance {
  return {
    source: "CoinGecko Pro",
    endpoint,
    retrievedAt: new Date().toISOString(),
    dataTimestamp,
    currency,
    isStale: isStale(cachedAt, category),
  };
}

async function cachedCall<T>(
  category: CacheCategory,
  cacheKey: string,
  endpoint: string,
  params: Record<string, string>,
  currency: string,
  validate: (raw: unknown) => T,
): Promise<ProviderResult<T>> {
  const hit = cacheGet(cacheKey, category);
  if (hit) {
    return ok(validate(hit.value), provenanceFor(endpoint, currency, category, hit.cachedAt));
  }
  try {
    const raw = await fetchJson(endpoint, params);
    const data = validate(raw);
    cacheSet(cacheKey, raw);
    const cachedAt = cache.get(cacheKey)!.cachedAt;
    return ok(data, provenanceFor(endpoint, currency, category, cachedAt));
  } catch (err) {
    if (err instanceof ProviderHttpError) {
      return fail<T>(err.status, err.reason, endpoint, currency);
    }
    return fail<T>(0, "unknown_error", endpoint, currency);
  }
}

/** GET /global — cached 60s */
export async function getGlobal(
  currency = "usd",
): Promise<ProviderResult<GlobalMarketData>> {
  return cachedCall<GlobalMarketData>(
    "global",
    `global:${currency}`,
    "/global",
    {},
    currency,
    (raw) => {
      const parsed = globalSchema.safeParse(raw);
      if (!parsed.success) {
        throw new ProviderHttpError(0, "validation_failed");
      }
      const d = parsed.data.data;
      return {
        totalMarketCapUsd: d.total_market_cap.usd ?? NaN,
        totalVolumeUsd: d.total_volume.usd ?? NaN,
        marketCapChange24hPct: d.market_cap_change_percentage_24h_usd,
        btcDominancePct: d.market_cap_percentage.btc ?? NaN,
        ethDominancePct: d.market_cap_percentage.eth ?? NaN,
        activeCryptocurrencies: d.active_cryptocurrencies,
        markets: d.markets,
      };
    },
  );
}

/** GET /coins/markets — cached 60s. Universe is defined by `ids` or `per_page`+`order`. */
export async function getMarkets(
  opts: { ids?: string[]; perPage?: number; page?: number; sparkline?: boolean } = {},
  currency = "usd",
): Promise<ProviderResult<MarketCoin[]>> {
  const params: Record<string, string> = {
    vs_currency: currency,
    order: "market_cap_desc",
    per_page: String(opts.perPage ?? 100),
    page: String(opts.page ?? 1),
    sparkline: String(opts.sparkline ?? false),
  };
  if (opts.ids && opts.ids.length > 0) params.ids = opts.ids.join(",");

  const cacheKey = `markets:${currency}:${params.ids ?? ""}:${params.per_page}:${params.page}:${params.sparkline}`;
  return cachedCall<MarketCoin[]>(
    "markets",
    cacheKey,
    "/coins/markets",
    params,
    currency,
    (raw) => {
      const parsed = marketsSchema.safeParse(raw);
      if (!parsed.success) throw new ProviderHttpError(0, "validation_failed");
      return parsed.data.map((c) => ({
        id: c.id,
        symbol: c.symbol,
        name: c.name,
        image: c.image,
        currentPrice: c.current_price,
        marketCap: c.market_cap,
        marketCapRank: c.market_cap_rank,
        totalVolume: c.total_volume,
        priceChange24hPct: c.price_change_percentage_24h,
        sparkline7d: c.sparkline_in_7d ? c.sparkline_in_7d.price : null,
        lastUpdated: c.last_updated ?? null,
      }));
    },
  );
}

/** GET /coins/{id} — cached 120s */
export async function getCoinDetail(
  id: string,
  currency = "usd",
): Promise<ProviderResult<CoinDetail>> {
  return cachedCall<CoinDetail>(
    "coin_detail",
    `coin:${id}:${currency}`,
    `/coins/${encodeURIComponent(id)}`,
    {
      localization: "false",
      tickers: "false",
      market_data: "true",
      community_data: "false",
      developer_data: "false",
      sparkline: "false",
    },
    currency,
    (raw) => {
      const parsed = coinSchema.safeParse(raw);
      if (!parsed.success) throw new ProviderHttpError(0, "validation_failed");
      const md = parsed.data.market_data;
      const pick = (r?: Record<string, number> | null) => r?.[currency] ?? r?.usd ?? null;
      return {
        id: parsed.data.id,
        symbol: parsed.data.symbol,
        name: parsed.data.name,
        imageLarge: parsed.data.image?.large ?? null,
        descriptionEn: parsed.data.description?.en ?? null,
        currentPriceUsd: pick(md.current_price),
        marketCapUsd: pick(md.market_cap),
        marketCapRank: md.market_cap_rank ?? null,
        totalVolumeUsd: pick(md.total_volume),
        priceChangePct: {
          h24: md.price_change_percentage_24h ?? null,
          d7: md.price_change_percentage_7d ?? null,
          d30: md.price_change_percentage_30d ?? null,
        },
        high24hUsd: pick(md.high_24h),
        low24hUsd: pick(md.low_24h),
        athUsd: pick(md.ath),
        athChangePct: md.ath_change_percentage?.[currency] ?? md.ath_change_percentage?.usd ?? null,
        atlUsd: pick(md.atl),
        circulatingSupply: md.circulating_supply ?? null,
        totalSupply: md.total_supply ?? null,
        lastUpdated: md.last_updated ?? null,
      };
    },
  );
}

/** GET /coins/{id}/market_chart — cached 300s */
export async function getMarketChart(
  id: string,
  days: 1 | 7 | 30 | 90,
  currency = "usd",
): Promise<ProviderResult<ChartSeries>> {
  return cachedCall<ChartSeries>(
    "market_chart",
    `chart:${id}:${days}:${currency}`,
    `/coins/${encodeURIComponent(id)}/market_chart`,
    { vs_currency: currency, days: String(days) },
    currency,
    (raw) => {
      const parsed = chartSchema.safeParse(raw);
      if (!parsed.success) throw new ProviderHttpError(0, "validation_failed");
      return {
        prices: parsed.data.prices.map(([timestamp, price]) => ({ timestamp, price })),
        volumes: (parsed.data.total_volumes ?? []).map(([timestamp, volume]) => ({
          timestamp,
          volume,
        })),
      };
    },
  );
}

/** GET /search — cached 600s */
export async function searchCoins(
  query: string,
  currency = "usd",
): Promise<ProviderResult<SearchResult[]>> {
  return cachedCall<SearchResult[]>(
    "search",
    `search:${query.toLowerCase()}`,
    "/search",
    { query },
    currency,
    (raw) => {
      const parsed = searchSchema.safeParse(raw);
      if (!parsed.success) throw new ProviderHttpError(0, "validation_failed");
      return parsed.data.coins.slice(0, 20).map((c) => ({
        id: c.id,
        name: c.name,
        symbol: c.symbol,
        marketCapRank: c.market_cap_rank ?? null,
        thumb: c.thumb ?? c.large ?? null,
      }));
    },
  );
}

/** Convenience: aggregate { global, top markets, btc, eth } for the overview. */
export async function getMarketOverview(
  currency = "usd",
): Promise<ProviderResult<{
  global: GlobalMarketData;
  topMarkets: MarketCoin[];
  btc: MarketCoin | null;
  eth: MarketCoin | null;
}>> {
  const [globalRes, marketsRes] = await Promise.all([
    getGlobal(currency),
    getMarkets({ perPage: 50, sparkline: false }, currency),
  ]);
  if (globalRes.error) {
    return fail(globalRes.error.status, globalRes.error.reason, "/global", currency);
  }
  if (marketsRes.error) {
    return fail(marketsRes.error.status, marketsRes.error.reason, "/coins/markets", currency);
  }
  const top = marketsRes.data!;
  return ok({
    global: globalRes.data!,
    topMarkets: top.slice(0, 10),
    btc: top.find((c) => c.id === "bitcoin") ?? null,
    eth: top.find((c) => c.id === "ethereum") ?? null,
  }, globalRes.provenance!);
}

export const coingecko = {
  getGlobal,
  getMarkets,
  getCoinDetail,
  getMarketChart,
  searchCoins,
  getMarketOverview,
  clearProviderCache,
};

export default coingecko;
