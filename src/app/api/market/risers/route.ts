import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/market/risers
 *
 * DOCUMENTED UNIVERSE: Solana DEX pools from CoinGecko Onchain /pools/megafilter,
 * 3 pages (60 pools) ordered by 24h volume desc. No liquidity filter is passed to
 * the API (it is not honoured by the endpoint) — pools are screened locally:
 *
 *  - reserve_in_usd >= $150k        (deep enough to exit without moving the pool)
 *  - 24h price change in (1%, 100%) (actually rising, without an obvious rug print)
 *  - volume/liquidity ratio < 25    (turnover sanity — excludes wash-traded pools)
 *  - h24 transactions >= 50         (real participation, not a bot pair)
 *
 * Pools failing the screen are counted and reported, never silently dropped.
 * This is a liquidity screen, not a recommendation.
 */

const MIN_LIQUIDITY_USD = 150_000;
const MIN_CHANGE_PCT = 1;
const MAX_CHANGE_PCT = 100;
const MAX_VOL_LIQ_RATIO = 25;
const MIN_TX_24H = 50;

type CachedResponse = { payload: unknown; fetchedAt: number };
let cache: CachedResponse | null = null;
const CACHE_MS = 60_000;

type PoolAttributes = {
  name: string;
  address: string;
  base_token_price_usd: string | null;
  reserve_in_usd: string | null;
  fdv_usd: string | null;
  price_change_percentage: Record<string, string | null>;
  volume_usd: Record<string, string | null>;
  transactions: Record<string, { buys: number; sells: number }>;
};

function num(v: string | null | undefined): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function riskTag(liquidityUsd: number, volLiqRatio: number, changePct: number): string {
  if (liquidityUsd >= 1_000_000 && volLiqRatio < 5 && changePct < 25) return "low";
  if (liquidityUsd >= 500_000 && volLiqRatio < 12) return "moderate";
  return "elevated";
}

export async function GET() {
  if (cache && Date.now() - cache.fetchedAt < CACHE_MS) {
    return NextResponse.json({ ok: true, data: cache.payload, provenance: {
      source: "coingecko-onchain-pro", retrievedAt: new Date(cache.fetchedAt).toISOString(), isStale: false } });
  }

  const key = process.env.COINGECKO_API_KEY;
  if (!key) {
    return NextResponse.json({ ok: false, data: null, error: { status: 0, reason: "missing_api_key" } }, { status: 503 });
  }

  let pools: PoolAttributes[] = [];
  try {
    const pages = await Promise.all(
      [1, 2, 3].map((pg) =>
        fetch(
          `https://pro-api.coingecko.com/api/v3/onchain/pools/megafilter?networks=solana&page=${pg}&sort=h24_volume_usd_desc`,
          { headers: { "x-cg-pro-api-key": key, accept: "application/json" }, cache: "no-store" },
        ).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))),
      ),
    );
    pools = pages.flatMap((d) => (Array.isArray(d?.data) ? d.data : [])).map((p: { attributes: PoolAttributes }) => p.attributes);
  } catch {
    return NextResponse.json({ ok: false, data: null, error: { status: 0, reason: "upstream_unavailable" } }, { status: 503 });
  }

  const seen = new Set<string>();
  let screenedOut = 0;
  const risers: Array<{
    poolName: string;
    poolAddress: string;
    baseSymbol: string;
    priceUsd: number;
    change24hPct: number;
    liquidityUsd: number;
    volume24hUsd: number;
    transactions24h: number;
    volLiqRatio: number;
    risk: string;
  }> = [];

  for (const a of pools) {
    if (seen.has(a.address)) continue;
    seen.add(a.address);

    const liquidityUsd = num(a.reserve_in_usd);
    const volume24hUsd = num(a.volume_usd?.h24);
    const change24hPct = num(a.price_change_percentage?.h24);
    const tx = a.transactions?.h24;
    const transactions24h = (tx?.buys ?? 0) + (tx?.sells ?? 0);
    const volLiqRatio = volume24hUsd / Math.max(liquidityUsd, 1);

    const passes =
      liquidityUsd >= MIN_LIQUIDITY_USD &&
      change24hPct > MIN_CHANGE_PCT &&
      change24hPct < MAX_CHANGE_PCT &&
      volLiqRatio < MAX_VOL_LIQ_RATIO &&
      transactions24h >= MIN_TX_24H;

    if (!passes) {
      screenedOut += 1;
      continue;
    }

    risers.push({
      poolName: a.name,
      poolAddress: a.address,
      baseSymbol: a.name.split("/")[0]?.trim() ?? "?",
      priceUsd: num(a.base_token_price_usd),
      change24hPct: Math.round(change24hPct * 10) / 10,
      liquidityUsd: Math.round(liquidityUsd),
      volume24hUsd: Math.round(volume24hUsd),
      transactions24h,
      volLiqRatio: Math.round(volLiqRatio * 10) / 10,
      risk: riskTag(liquidityUsd, volLiqRatio, change24hPct),
    });
  }

  risers.sort((x, y) => y.volume24hUsd - x.volume24hUsd);

  const payload = {
    universe: "Solana DEX pools, CoinGecko Onchain megafilter, top 60 by 24h volume",
    poolsScreened: seen.size,
    poolsPassing: risers.length,
    poolsScreenedOut: screenedOut,
    criteria: {
      minLiquidityUsd: MIN_LIQUIDITY_USD,
      change24hRangePct: [MIN_CHANGE_PCT, MAX_CHANGE_PCT],
      maxVolLiqRatio: MAX_VOL_LIQ_RATIO,
      minTransactions24h: MIN_TX_24H,
    },
    risers: risers.slice(0, 10),
    disclaimer: "A liquidity screen, not a recommendation. Risers passing today's filters are listed; everything else failed one or more criteria.",
  };

  cache = { payload, fetchedAt: Date.now() };
  return NextResponse.json({ ok: true, data: payload, provenance: {
    source: "coingecko-onchain-pro", retrievedAt: new Date(cache.fetchedAt).toISOString(), isStale: false } });
}
