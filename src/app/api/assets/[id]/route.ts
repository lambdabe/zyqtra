import { NextRequest, NextResponse } from "next/server";
import { coingecko } from "@/lib/providers/coingecko";

export const dynamic = "force-dynamic";

/** GET /api/assets/[id] — normalized CoinGecko coin detail. */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const result = await coingecko.getCoinDetail(id);

  if (result.error || !result.data) {
    const status = result.error?.reason === "not_found" ? 404 : 503;
    return NextResponse.json(
      {
        ok: false,
        data: null,
        error: result.error ?? { status: 0, reason: "unknown_error" },
        provenance: result.provenance,
      },
      { status },
    );
  }

  return NextResponse.json({ ok: true, data: result.data, provenance: result.provenance });
}
