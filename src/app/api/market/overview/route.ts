import { NextRequest, NextResponse } from "next/server";
import { coingecko } from "@/lib/providers/coingecko";

export const dynamic = "force-dynamic";

/**
 * GET /api/market/overview?currency=usd
 * Global market stats + top-10 markets + BTC/ETH rows.
 */
export async function GET(req: NextRequest) {
  const currency = req.nextUrl.searchParams.get("currency") ?? "usd";

  const result = await coingecko.getMarketOverview(currency);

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

  return NextResponse.json({
    ok: true,
    data: result.data,
    provenance: result.provenance,
  });
}
