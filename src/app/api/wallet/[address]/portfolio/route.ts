import { NextResponse } from "next/server";
import { isBase58Address } from "@/lib/base58";
import { getBalance, getParsedTokenAccountsByOwner, SolanaError } from "@/lib/providers/solana";
import { fetchPrice } from "@/lib/providers/jupiter";
import { lookupByMint } from "@/config/token-mappings";

const SOL_MINT = "So11111111111111111111111111111111111111112";

interface HoldingOut {
  mint: string;
  symbol: string | null;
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

  // Price every holding from Jupiter price history (SOL balance included).
  const priceByMint = new Map<string, number | null>();
  const mints = [SOL_MINT, ...holdings.map((h) => h.mint)];
  await Promise.all(
    mints.map(async (m) => {
      if (priceByMint.has(m)) return;
      try {
        priceByMint.set(m, (await fetchPrice(m)) ?? null);
      } catch {
        priceByMint.set(m, null);
      }
    }),
  );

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
    return {
      mint: h.mint,
      symbol: lookupByMint(h.mint)?.symbol ?? null,
      amount: Number.isFinite(amount) ? amount : null,
      decimals: h.decimals,
      priceUsd: price,
      valueUsd,
      concentrationPct: null,
      priceStatus: price !== null ? "priced" : "price_fetch_failed",
    };
  });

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
          ? "price lookup failed — token value not estimated, excluded from totals"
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

  warnings.push("Token accounts with Token-2022 extensions and inner ATA state may be missed by jsonParsed queries on the public RPC.");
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
      { source: "Solana", endpoint: "api.mainnet-beta.solana.com", note: "public RPC" },
      { source: "Jupiter", endpoint: "lite-api.jup.ag/price/v3", note: "token prices" },
    ],
    warnings,
  } satisfies PortfolioOut & { solConcentrationPct: number | null });
}
