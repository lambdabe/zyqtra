import { NextResponse } from "next/server";
import { isBase58Address } from "@/lib/base58";
import { getBalance, getParsedTokenAccountsByOwner, SolanaError } from "@/lib/providers/solana";
import { fetchPricesBatch, fetchTokensMetaBatch } from "@/lib/providers/jupiter";
import { lookupByMint } from "@/config/token-mappings";

const SOL_MINT = "So11111111111111111111111111111111111111112";

interface HoldingOut {
  mint: string;
  symbol: string | null;
  name: string | null;
  amount: number | null;
  decimals: number;
  priceUsd: number | null;
  valueUsd: number | null;
  concentrationPct: number | null;
  priceStatus: "priced" | "unpriced" | "price_fetch_failed";
}

interface PortfolioOut {
  ok: true;
  status: "ok" | "insufficient_data";
  address: string;
  reason?: string;
  solBalance: { lamports: number; sol: number; priceUsd: number | null; valueUsd: number | null } | null;
  holdings: HoldingOut[];
  unpricedTokens: Array<{ mint: string; amount: number | null; symbol: string | null; note: string }>;
  totalValueUsd: number | null;
  largestHoldingPct: number | null;
  dataSources: Array<{ source: string; endpoint: string; note: string }>;
  warnings: string[];
}

function toUnits(raw: string, decimals: number): number {
  return Number(raw) / 10 ** decimals;
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/** Run batches with bounded concurrency to respect public-API rate limits. */
async function runLimited<T>(batches: T[], concurrency: number, fn: (b: T) => Promise<void>): Promise<number> {
  let failures = 0;
  for (let i = 0; i < batches.length; i += concurrency) {
    const results = await Promise.allSettled(batches.slice(i, i + concurrency).map((b) => fn(b)));
    failures += results.filter((r) => r.status === "rejected").length;
  }
  return failures;
}

export async function GET(_req: Request, ctx: { params: Promise<{ address: string }> }) {
  const { address } = await ctx.params;

  if (!isBase58Address(address)) {
    return NextResponse.json(
      { ok: false, status: "invalid_input", errors: ["address must be a valid base58 Solana public key (32–44 chars)"] },
      { status: 400 },
    );
  }

  const warnings: string[] = [];
  let solLamports: number | null = null;
  let holdings: { mint: string; amountRaw: string; decimals: number; uiAmount: number | null }[] = [];

  try {
    const balance = await getBalance(address);
    solLamports = balance.lamports;
  } catch (e) {
    return NextResponse.json({
      ok: true,
      status: "insufficient_data",
      address,
      reason: `SOL balance unavailable via RPC: ${e instanceof SolanaError ? `${e.code}: ${e.message}` : String(e)}`,
      solBalance: null,
      holdings: [] as HoldingOut[],
      unpricedTokens: [],
      totalValueUsd: null,
      largestHoldingPct: null,
      dataSources: [{ source: "Solana", endpoint: "api.mainnet-beta.solana.com", note: "public RPC, rate-limited" }],
      warnings,
    } satisfies PortfolioOut);
  }

  try {
    holdings = await getParsedTokenAccountsByOwner(address);
  } catch (e) {
    warnings.push(
      `SPL token accounts unavailable via RPC: ${e instanceof SolanaError ? `${e.code}: ${e.message}` : String(e)} — listing SOL only`,
    );
  }

  // Resolve symbols/names (and prices when present) for all mints via Jupiter tokens/v2/search (batched, rate-limit friendly).
  const mints = [SOL_MINT, ...holdings.map((h) => h.mint)];
  const metaByMint = new Map<string, { symbol: string | null; name: string | null }>();
  const priceByMint = new Map<string, number | null>();
  const metaBatches = chunk(mints, 100);
  const metaFailures = await runLimited(metaBatches, 3, async (b) => {
    const got = await fetchTokensMetaBatch(b);
    for (const [m, meta] of got) {
      metaByMint.set(m, { symbol: meta.symbol, name: meta.name });
      priceByMint.set(m, meta.usdPrice);
    }
    for (const m of b) if (!priceByMint.has(m)) priceByMint.set(m, null);
  });
  if (metaFailures > 0) {
    warnings.push(
      `Some token symbols/prices could not be resolved from Jupiter token metadata (${metaFailures}/${metaBatches.length} metadata batches failed) — affected tokens show the mint address and may be unpriced.`,
    );
  }
  // Fallback: price/v3 for mints still missing a price (e.g. SOL, mapped tokens, metadata misses).
  const needPrice = mints.filter((m) => (priceByMint.get(m) ?? null) === null);
  const priceBatches = chunk(needPrice, 100);
  const priceFailures = await runLimited(priceBatches, 3, async (b) => {
    const got = await fetchPricesBatch(b);
    for (const [m, p] of got) priceByMint.set(m, p);
  });
  if (priceFailures > 0) {
    warnings.push(
      `Jupiter price fallback failed for ${priceFailures}/${priceBatches.length} batches — affected tokens are unpriced (values not estimated)`,
    );
  }
  for (const m of mints) if (!priceByMint.has(m)) priceByMint.set(m, null);
  if (needPrice.length === 0) {
    // metadata covered everything
  }

  const solPrice = priceByMint.get(SOL_MINT) ?? null;
  const solBalanceOut = {
    lamports: solLamports!,
    sol: solLamports! / 1e9,
    priceUsd: solPrice,
    valueUsd: solPrice !== null ? (solLamports! / 1e9) * solPrice : null,
  };

  const holdingsOut: HoldingOut[] = holdings.map((h) => {
    const price = priceByMint.get(h.mint) ?? null;
    const amount = h.uiAmount ?? toUnits(h.amountRaw, h.decimals);
    const valueUsd = price !== null && Number.isFinite(amount) ? amount * price : null;
    const mapped = lookupByMint(h.mint);
    const meta = metaByMint.get(h.mint);
    return {
      mint: h.mint,
      symbol: mapped?.symbol ?? meta?.symbol ?? null,
      name: meta?.name ?? mapped?.coingeckoId ?? null,
      amount: Number.isFinite(amount) ? amount : null,
      decimals: h.decimals,
      priceUsd: price,
      valueUsd,
      concentrationPct: null,
      priceStatus: price !== null ? "priced" : "price_fetch_failed",
    };
  });
  holdingsOut.sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1));

  const pricedValues = holdingsOut.map((h) => h.valueUsd ?? 0);
  const pricedSum = solBalanceOut.valueUsd !== null ? solBalanceOut.valueUsd + pricedValues.reduce((a, b) => a + b, 0) : null;

  const unpricedTokens = holdingsOut
    .filter((h) => h.valueUsd === null)
    .map((h) => ({
      mint: h.mint,
      amount: h.amount,
      symbol: h.symbol,
      note:
        h.priceStatus === "price_fetch_failed"
          ? "no price available from Jupiter — token value not estimated, excluded from totals"
          : "no price available — token value not estimated, excluded from totals",
    }));

  if (pricedSum !== null) {
    for (const h of holdingsOut) {
      h.concentrationPct = h.valueUsd !== null && pricedSum > 0 ? h.valueUsd / pricedSum : null;
    }
  }
  const solConc =
    pricedSum !== null && solBalanceOut.valueUsd !== null && pricedSum > 0
      ? solBalanceOut.valueUsd / pricedSum
      : null;

  const allValues = [
    ...(solBalanceOut.valueUsd !== null ? [solBalanceOut.valueUsd] : []),
    ...holdingsOut.map((h) => h.valueUsd ?? 0),
  ];
  const largestHoldingPct =
    pricedSum !== null && pricedSum > 0 && allValues.length > 0 ? Math.max(...allValues) / pricedSum : null;

  warnings.push("Unpriced tokens are excluded from totals and concentration — values are not estimated or fabricated.");

  return NextResponse.json({
    ok: true,
    status: "ok",
    address,
    solBalance: solBalanceOut,
    solConcentrationPct: solConc,
    holdings: holdingsOut,
    unpricedTokens,
    totalValueUsd: pricedSum,
    largestHoldingPct,
    dataSources: [
      { source: "Solana", endpoint: "api.mainnet-beta.solana.com", note: "public RPC — SPL Token & Token-2022 accounts" },
      { source: "Jupiter", endpoint: "lite-api.jup.ag/price/v3", note: "batched token prices" },
      { source: "Jupiter", endpoint: "lite-api.jup.ag/tokens/v2/search", note: "token metadata for unmapped mints" },
    ],
    warnings,
  } satisfies PortfolioOut & { solConcentrationPct: number | null });
}
