import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { coingecko } from "@/lib/providers/coingecko";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  q: z.string().trim().min(1).max(100),
});

/** GET /api/assets/search?q=<query> */
export async function GET(req: NextRequest) {
  const parsed = querySchema.safeParse({ q: req.nextUrl.searchParams.get("q") ?? "" });
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, data: null, error: { status: 400, reason: "invalid_query" } },
      { status: 400 },
    );
  }

  const result = await coingecko.searchCoins(parsed.data.q);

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
