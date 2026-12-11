import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { coingecko } from "@/lib/providers/coingecko";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  days: z.union([z.literal("1"), z.literal("7"), z.literal("30"), z.literal("90")]),
});

/** GET /api/assets/[id]/history?days=1|7|30|90 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const parsed = querySchema.safeParse({
    days: req.nextUrl.searchParams.get("days") ?? "7",
  });
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        data: null,
        error: {
          status: 400,
          reason: "invalid_days",
        },
      },
      { status: 400 },
    );
  }
  const days = Number(parsed.data.days) as 1 | 7 | 30 | 90;

  const result = await coingecko.getMarketChart(id, days);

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
