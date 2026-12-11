import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { coingecko } from "@/lib/providers/coingecko";
import { computeVolatility, type Interval } from "@/lib/quant/volatility";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  days: z
    .string()
    .regex(/^(1|7|30|90)$/)
    .default("30"),
});

/**
 * GET /api/assets/[id]/volatility?days=1|7|30|90
 *
 * Pipeline:
 *  1. Pull price history from the CoinGecko provider (Zod-validated upstream).
 *  2. Sanitize: sort ascending by timestamp, keep strictly positive prices only.
 *  3. Compute log returns over consecutive surviving points.
 *  4. Infer the bar interval from the median timestamp spacing and map it onto
 *     the quant engine's intervals: median spacing <= 90 min -> "hourly"
 *     (annualization N = 8,760), otherwise -> "daily" (N = 365).
 *  5. Delegate σ estimation and annualization to the deterministic engine in
 *     src/lib/quant/volatility.ts (sample StdDev, ddof=1; σ × √N).
 *
 * Never fabricates a figure: insufficient data or upstream failure returns an
 * explicit error envelope with a machine-readable reason.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const parsed = querySchema.safeParse({
    days: req.nextUrl.searchParams.get("days") ?? "30",
  });
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, data: null, error: { status: 400, reason: "invalid_days" } },
      { status: 400 },
    );
  }
  const days = Number(parsed.data.days) as 1 | 7 | 30 | 90;

  const chart = await coingecko.getMarketChart(id, days);
  if (chart.error || !chart.data) {
    return NextResponse.json(
      {
        ok: false,
        data: null,
        error: chart.error ?? { status: 0, reason: "unknown_error" },
        provenance: chart.provenance,
      },
      { status: 503 },
    );
  }

  const all = chart.data.prices;
  const valid = all
    .filter((p) => Number.isFinite(p.timestamp) && Number.isFinite(p.price) && p.price > 0)
    .sort((a, b) => a.timestamp - b.timestamp);
  const dropped = all.length - valid.length;

  if (valid.length < 3) {
    return NextResponse.json(
      {
        ok: false,
        data: null,
        error: {
          status: 422,
          reason: "insufficient_data",
          message: `Need at least 3 valid positive price points to compute a sample std dev; got ${valid.length} of ${all.length}.`,
        },
        provenance: chart.provenance,
      },
      { status: 422 },
    );
  }

  const logReturns: number[] = [];
  const spacings: number[] = [];
  for (let i = 1; i < valid.length; i++) {
    logReturns.push(Math.log(valid[i].price / valid[i - 1].price));
    spacings.push(valid[i].timestamp - valid[i - 1].timestamp);
  }

  spacings.sort((a, b) => a - b);
  const mid = Math.floor(spacings.length / 2);
  const medianSpacing =
    spacings.length % 2 === 0 ? (spacings[mid - 1] + spacings[mid]) / 2 : spacings[mid];
  const interval: Interval = medianSpacing <= 90 * 60 * 1000 ? "hourly" : "daily";

  const vol = computeVolatility(logReturns, interval, 3);

  if (vol.status !== "ok" || vol.annualizedVol === null || vol.stdDev === null) {
    return NextResponse.json(
      {
        ok: false,
        data: null,
        error: {
          status: 422,
          reason: "insufficient_data",
          message: vol.reason ?? "Insufficient samples for a std-dev estimate.",
        },
        provenance: chart.provenance,
      },
      { status: 422 },
    );
  }

  // Point-in-time period return over the window (from validated prices).
  const first = valid[0];
  const last = valid[valid.length - 1];
  const periodReturnPct = first.price > 0 ? ((last.price / first.price) - 1) * 100 : null;

  return NextResponse.json({
    ok: true,
    data: {
      annualized: vol.annualizedVol,
      perInterval: vol.stdDev,
      returns: vol.samples,
      pointsUsed: valid.length,
      pointsDropped: dropped,
      interval: vol.interval,
      annualizationFactor: vol.annualizationN,
      calcVersion: vol.CALC_VERSION,
      periodReturnPct,
      windowDays: days,
    },
    provenance: chart.provenance,
  });
}
