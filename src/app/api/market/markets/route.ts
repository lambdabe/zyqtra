import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { coingecko } from "@/lib/providers/coingecko";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  per_page: z.coerce.number().int().min(1).max(250).default(100),
  page: z.coerce.number().int().min(1).max(50).default(1),
  sparkline: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

/** GET /api/market/markets?per_page=100&page=1&sparkline=true — CoinGecko top markets. */
export async function GET(req: NextRequest) {
  const parsed = querySchema.safeParse({
    per_page: req.nextUrl.searchParams.get("per_page") ?? undefined,
    page: req.nextUrl.searchParams.get("page") ?? undefined,
    sparkline: req.nextUrl.searchParams.get("sparkline") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, data: null, error: { status: 400, reason: "invalid_params" } },
      { status: 400 },
    );
  }
  const { per_page, page, sparkline } = parsed.data;

  const result = await coingecko.getMarkets({ perPage: per_page, page, sparkline });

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

  return NextResponse.json({ ok: true, data: result.data, provenance: result.provenance });
}
