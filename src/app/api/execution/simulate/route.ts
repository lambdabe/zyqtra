import { NextResponse } from "next/server";
import { z } from "zod";
import { lookupByMint, lookupMapping } from "@/config/token-mappings";
import { fetchQuote, fetchTokenDecimals, fetchPriceHistory, fetchPrice } from "@/lib/providers/jupiter";
import { getMarketChart } from "@/lib/providers/coingecko";
import { simulateExecution } from "@/lib/quant/simulate";

const InputSchema = z
  .object({
    coingeckoId: z.string().min(1).optional(),
    mint: z.string().min(1).optional(),
    side: z.enum(["buy", "sell"]),
    amount: z.number().positive().finite(),
    slippageBps: z.number().int().min(0).max(1000).optional(),
    targetPositionUsd: z.number().positive().finite().optional(),
  })
  .refine((v) => Boolean(v.coingeckoId || v.mint), {
    message: "either coingeckoId or mint is required",
  });

const DEFAULT_SLIPPAGE_BPS = 50;

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, errors: ["request body is not valid JSON"] },
      { status: 400 },
    );
  }

  const parsed = InputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) },
      { status: 400 },
    );
  }

  const input = parsed.data;
  let mint = input.mint ?? null;
  let symbol: string | null = null;

  if (input.coingeckoId) {
    const mapping = lookupMapping(input.coingeckoId);
    if (!mapping || mapping.solanaMint === null) {
      return NextResponse.json(
        {
          ok: false,
          status: "invalid_input",
          errors: [
            input.coingeckoId === "bitcoin" || input.coingeckoId === "ethereum"
              ? `asset '${input.coingeckoId}' has no Solana mint — execution simulation only supports Solana assets`
              : `unknown coingeckoId '${input.coingeckoId}'`,
          ],
        },
        { status: 400 },
      );
    }
    mint = mapping.solanaMint;
    symbol = mapping.symbol;
  } else if (mint) {
    symbol = lookupByMint(mint)?.symbol ?? null;
  }

  const result = await simulateExecution(
    {
      coingeckoId: input.coingeckoId,
      mint: mint!,
      side: input.side,
      amount: input.amount,
      slippageBps: input.slippageBps ?? DEFAULT_SLIPPAGE_BPS,
      targetPositionUsd: input.targetPositionUsd ?? null,
    },
    {
      quote: fetchQuote,
      decimals: fetchTokenDecimals,
      assetPrice: fetchPrice,
      priceHistory: async (assetMint: string) => {
        // Prefer CoinGecko historical series (deterministic, cached 300s);
        // fall back to the Jupiter history provider if no CG mapping exists.
        if (input.coingeckoId) {
          const chart = await getMarketChart(input.coingeckoId, 30);
          if (chart.data && chart.data.prices.length > 1) {
            return chart.data.prices.map((p) => ({ timestamp: p.timestamp, price: p.price }));
          }
        }
        return fetchPriceHistory(assetMint);
      },
      solPriceUsd: () => fetchPrice("So11111111111111111111111111111111111111112"),
      nowIso: () => new Date().toISOString(),
    },
  );

  if (result.status === "invalid_input") {
    return NextResponse.json({ ok: false, status: "invalid_input", errors: result.errors }, { status: 400 });
  }
  if (result.status === "error") {
    return NextResponse.json(
      { ok: false, status: "error", error: result.error, partial: result.partial ?? null },
      { status: 502 },
    );
  }

  return NextResponse.json({
    ok: true,
    asset: { ...result.snapshot.asset, symbol },
    snapshot: result.snapshot,
  });
}
