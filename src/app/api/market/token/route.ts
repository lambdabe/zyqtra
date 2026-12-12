import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/market/token?mint=<base58>
 *
 * Resolve any Solana mint to tradable metadata via Jupiter tokens/v2/search
 * (keyless). Returns the exact-id hit only — no fuzzy prefix matches — so a
 * pasted contract address always resolves to the token that owns it.
 */
const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function GET(req: NextRequest) {
  const mint = req.nextUrl.searchParams.get("mint")?.trim() ?? "";
  if (!MINT_RE.test(mint)) {
    return NextResponse.json(
      { ok: false, data: null, error: { status: 400, reason: "invalid_mint" } },
      { status: 400 },
    );
  }

  try {
    const res = await fetch(
      `https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(mint)}`,
      { headers: { accept: "application/json" }, cache: "no-store" },
    );
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, data: null, error: { status: res.status, reason: "upstream_error" } },
        { status: 502 },
      );
    }
    const hits = (await res.json()) as Array<{
      id: string;
      symbol: string;
      name: string;
      decimals: number;
      usdPrice: number | null;
      icon: string | null;
    }>;
    const hit = hits.find((t) => t.id === mint);
    if (!hit) {
      return NextResponse.json(
        { ok: false, data: null, error: { status: 404, reason: "not_listed" } },
        { status: 404 },
      );
    }
    return NextResponse.json({
      ok: true,
      data: {
        mint: hit.id,
        symbol: hit.symbol,
        name: hit.name,
        decimals: hit.decimals,
        usdPrice: hit.usdPrice,
        icon: hit.icon,
      },
      provenance: { source: "jupiter-token-search", retrievedAt: new Date().toISOString(), isStale: false },
    });
  } catch {
    return NextResponse.json(
      { ok: false, data: null, error: { status: 0, reason: "upstream_unavailable" } },
      { status: 503 },
    );
  }
}
