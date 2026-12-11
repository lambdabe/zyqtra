import { NextRequest, NextResponse } from "next/server";
import { coingecko } from "@/lib/providers/coingecko";

export const dynamic = "force-dynamic";

/**
 * GET /api/market/breadth?currency=usd&limit=250
 *
 * Breadth = share of assets advancing vs declining over the trailing 24h.
 *
 * DOCUMENTED UNIVERSE: the `limit` highest-market-cap assets as returned by
 * CoinGecko /coins/markets ordered by market_cap_desc (default 250 = the
 * documented CoinGecko top-250 page). Breadth figures are only meaningful
 * relative to this universe and say nothing about assets outside it.
 */
export async function GET(req: NextRequest) {
  const currency = req.nextUrl.searchParams.get("currency") ?? "usd";
  const limitRaw = Number(req.nextUrl.searchParams.get("limit") ?? "250");
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(1, Math.floor(limitRaw)), 250) : 250;

  const result = await coingecko.getMarkets({ perPage: limit, sparkline: false }, currency);

  if (result.error || !result.data) {
    return NextResponse.json(
      {
        ok: false,
        data: null,
        error: result.error ?? { status: 0, reason: "unknown_error" },
        provenance: result.provenance,
      },
      { status: 503 },
    );
  }

  const coins = result.data;
  let up = 0;
  let down = 0;
  let flat = 0;
  let unknown = 0;

  for (const c of coins) {
    if (c.priceChange24hPct === null || !Number.isFinite(c.priceChange24hPct)) unknown++;
    else if (c.priceChange24hPct > 0) up++;
    else if (c.priceChange24hPct < 0) down++;
    else flat++;
  }

  const classified = up + down + flat;

  const vals = coins
    .map((c) => c.priceChange24hPct)
    .filter((v): v is number => v !== null && Number.isFinite(v))
    .sort((a, b) => a - b);
  const mid = Math.floor(vals.length / 2);
  const medianChangePct =
    vals.length > 0 ? (vals.length % 2 === 0 ? (vals[mid - 1] + vals[mid]) / 2 : vals[mid]) : null;

  return NextResponse.json({
    ok: true,
    data: {
      universe: `Top ${coins.length} assets by market capitalization (CoinGecko /coins/markets, market_cap_desc, page 1)`,
      universeSize: coins.length,
      requestedLimit: limit,
      up,
      down,
      flat,
      unknown,
      advancesSharePct: classified > 0 ? (up / classified) * 100 : null,
      declinesSharePct: classified > 0 ? (down / classified) * 100 : null,
      advanceDeclineRatio: down > 0 ? up / down : up > 0 ? null : null,
      medianChangePct,
    },
    provenance: result.provenance,
  });
}
