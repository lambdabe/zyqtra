import { NextResponse } from "next/server";
import { z } from "zod";

/**
 * POST /api/execution/swap-tx
 * Asks Jupiter to assemble a swap transaction from a previously fetched
 * quoteResponse. Returns the serialized transaction only — all signing and
 * sending happens client-side with the user's wallet. No private keys here.
 */

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const InputSchema = z.object({
  quote: z
    .object({
      inputMint: z.string().min(32).max(44),
      outputMint: z.string().min(32).max(44),
      inAmount: z.string().min(1),
      outAmount: z.string().min(1),
    })
    .loose(),
  userPublicKey: z.string().regex(BASE58_RE, "userPublicKey must be a base58 Solana address"),
  devnet: z.boolean().optional().default(false),
});

const MAINNET_BASE = "https://lite-api.jup.ag/swap/v1";
// Jupiter's documented devnet base. Verified 2026-12-12: api.devnet.jup.ag does
// not resolve publicly (DNS NODATA from Google resolver). Kept as the
// configured base so the route reports the honest upstream failure.
const DEVNET_BASE = "https://api.devnet.jup.ag/swap/v1";
const TIMEOUT_MS = 15_000;

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, errors: ["request body is not valid JSON"] }, { status: 400 });
  }

  const parsed = InputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) },
      { status: 400 },
    );
  }

  const { quote, userPublicKey } = parsed.data;
  const base = parsed.data.devnet ? DEVNET_BASE : MAINNET_BASE;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${base}/swap`, {
      method: "POST",
      signal: controller.signal,
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ quoteResponse: quote, userPublicKey, wrapAndUnwrapSol: true }),
    });
  } catch (e) {
    clearTimeout(timer);
    const aborted = e instanceof Error && e.name === "AbortError";
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: parsed.data.devnet ? "DEVNET_UNAVAILABLE" : "UPSTREAM_TIMEOUT",
          message: aborted
            ? parsed.data.devnet
              ? "Devnet quoting unavailable — Jupiter devnet API not responding"
              : `Jupiter swap assembly timed out after ${TIMEOUT_MS}ms`
            : `Jupiter swap assembly connection failed: ${e instanceof Error ? e.message : String(e)}`,
        },
      },
      { status: 502 },
    );
  }
  clearTimeout(timer);

  if (!res.ok) {
    let detail = "";
    try {
      const txt = await res.text();
      detail = txt.slice(0, 500);
    } catch {
      /* no body */
    }
    return NextResponse.json(
      {
        ok: false,
        error: { code: "UPSTREAM_HTTP_ERROR", message: `Jupiter HTTP ${res.status} on ${base}/swap${detail ? `: ${detail}` : ""}` },
      },
      { status: 502 },
    );
  }

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "UPSTREAM_MALFORMED", message: "Jupiter returned non-JSON body on /swap" } },
      { status: 502 },
    );
  }

  const swapTransaction = (json as { swapTransaction?: unknown })?.swapTransaction;
  if (typeof swapTransaction !== "string" || swapTransaction.length === 0) {
    return NextResponse.json(
      { ok: false, error: { code: "UPSTREAM_MALFORMED", message: "Jupiter swap response missing swapTransaction field" } },
      { status: 502 },
    );
  }

  return NextResponse.json({
    ok: true,
    swapTransaction,
    provenance: {
      source: "Jupiter",
      endpoint: `${base}/swap`,
      retrievedAt: new Date().toISOString(),
      network: parsed.data.devnet ? "devnet" : "mainnet",
    },
  });
}
