/**
 * Pure execution-simulation orchestrator. All external calls are injected via
 * `providers` so this module is deterministic and unit-testable; the API route
 * wires in the real Jupiter/Solana providers.
 *
 * Buy  = spend USDC, receive the asset   → `amount` is USD (quote currency units)
 * Sell = spend the asset, receive USDC   → `amount` is asset token units
 *
 * Never fabricates: any missing provider input becomes an explicit
 * insufficient_data state with a reason.
 */

import { computeLogReturns, QuantError, type PriceObservation } from "./returns";
import { computeVolatility, type VolatilityResult, CALC_VERSION as VOLATILITY_CALC_VERSION } from "./volatility";
import { analyzePriceImpact } from "./priceImpact";
import { computeExecutionCost } from "./executionCost";
import { computeExitFeasibility, type ExitFeasibilityResult } from "./exitFeasibility";
import { assessRisk, type RiskAssessment } from "./risk";
import type { JupiterQuote, JupiterProvenance, PriceObservation as JupObservation } from "@/lib/providers/jupiter";

export const SIMULATION_CALC_VERSION = "execution-sim-v1";

export interface SimulationInput {
  coingeckoId?: string;
  mint?: string;
  side: "buy" | "sell";
  amount: number;
  slippageBps: number;
  targetPositionUsd?: number | null;
}

export interface SimulationProviders {
  quote: (p: {
    inputMint: string;
    outputMint: string;
    amountRaw: string;
    slippageBps: number;
  }) => Promise<{ quote: JupiterQuote; provenance: JupiterProvenance }>;
  decimals: (mint: string) => Promise<number | null>;
  /** Current USD price of a mint (e.g. Jupiter /price/v3), or null. */
  assetPrice: (mint: string) => Promise<number | null>;
  /**
   * Best-effort price series; may be unavailable on the live API (the lite
   * price-history endpoint is UA-restricted) — callers return null and the
   * simulation honestly reports insufficient_data for volatility.
   */
  priceHistory: (mint: string) => Promise<JupObservation[] | null>;
  solPriceUsd: () => Promise<number | null>;
  nowIso: () => string;
}

export interface QuoteSideSnapshot {
  status: "ok" | "error";
  quote: JupiterQuote | null;
  provenance: JupiterProvenance | null;
  error: { code: string; message: string } | null;
}

export interface SimulationSnapshot {
  CALC_VERSION: typeof SIMULATION_CALC_VERSION;
  params: SimulationInput;
  asset: { mint: string; symbol: string | null; decimals: number | null; known: boolean };
  quoteCurrency: { mint: string; symbol: string; decimals: number };
  forwardQuote: QuoteSideSnapshot;
  reverseQuote: QuoteSideSnapshot;
  expected: {
    outputAmountRaw: string | null;
    outputAmountUnits: number | null;
    executionPriceUsd: number | null;
    referencePriceUsd: number | null;
    notionalValueUsd: number | null;
  };
  priceImpact: ReturnType<typeof analyzePriceImpact> | null;
  executionCost: ReturnType<typeof computeExecutionCost> | null;
  exitFeasibility: ExitFeasibilityResult | null;
  volatility: VolatilityResult | null;
  risk: RiskAssessment | null;
  provenance: JupiterProvenance[];
  warnings: string[];
  /** ISO timestamp at which the simulation ran. */
  simulatedAt: string;
}

export type SimulationResult =
  | { status: "ok"; snapshot: SimulationSnapshot }
  | { status: "invalid_input"; errors: string[] }
  | {
      status: "error";
      error: { code: string; message: string };
      /** Partial snapshot when some data was gathered before failing. */
      partial?: Partial<SimulationSnapshot>;
    };

function toRawUnits(amount: number, decimals: number): string | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const raw = Math.round(amount * 10 ** decimals);
  return String(raw);
}

function quoteSnapshot(
  promise: Promise<{ quote: JupiterQuote; provenance: JupiterProvenance }>,
): Promise<QuoteSideSnapshot> {
  return promise
    .then((r) => ({ status: "ok" as const, quote: r.quote, provenance: r.provenance, error: null }))
    .catch((e: unknown) => ({
      status: "error" as const,
      quote: null,
      provenance: null,
      error: {
        code: e instanceof Error ? e.name : "UNKNOWN",
        message: e instanceof Error ? e.message : String(e),
      },
    }));
}

export async function simulateExecution(
  input: SimulationInput,
  providers: SimulationProviders,
): Promise<SimulationResult> {
  const warnings: string[] = [];
  const provenance: JupiterProvenance[] = [];

  const assetMint = input.mint ?? null;
  if (!assetMint) {
    return { status: "invalid_input", errors: ["mint could not be resolved from input"] };
  }
  if (input.side !== "buy" && input.side !== "sell") {
    return { status: "invalid_input", errors: [`side must be 'buy' or 'sell', got '${input.side}'`] };
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return { status: "invalid_input", errors: [`amount must be a positive finite number, got ${input.amount}`] };
  }

  const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  const quoteCurrency = { mint: USDC_MINT, symbol: "USDC", decimals: 6 };

  const [assetDecimals, solPrice, assetPriceNow] = await Promise.all([
    providers.decimals(assetMint),
    providers.solPriceUsd(),
    providers.assetPrice(assetMint).catch(() => null),
  ]);
  if (assetDecimals === null) warnings.push("asset decimals unavailable via token metadata — sell leg not quotable");

  // Forward quote.
  const forwardInputMint = input.side === "buy" ? quoteCurrency.mint : assetMint;
  const forwardOutputMint = input.side === "buy" ? assetMint : quoteCurrency.mint;
  const forwardAmountRaw =
    input.side === "buy"
      ? toRawUnits(input.amount, quoteCurrency.decimals)
      : assetDecimals !== null
        ? toRawUnits(input.amount, assetDecimals)
        : null;

  if (forwardAmountRaw === null) {
    return {
      status: "error",
      error: {
        code: "INSUFFICIENT_DATA",
        message: "cannot convert amount to raw units (missing decimals or invalid amount)",
      },
    };
  }

  const forwardPromise = providers.quote({
    inputMint: forwardInputMint,
    outputMint: forwardOutputMint,
    amountRaw: forwardAmountRaw,
    slippageBps: input.slippageBps,
  });

  // Reverse quote: sell the acquired amount back to the quote currency.
  const reversePromise = forwardPromise.then((fwd) =>
    providers.quote({
      inputMint: forwardOutputMint,
      outputMint: forwardInputMint,
      amountRaw: fwd.quote.outAmount,
      slippageBps: input.slippageBps,
    }),
  );

  const historyPromise = providers.priceHistory(assetMint).catch(() => null);

  const forward = await quoteSnapshot(forwardPromise);
  if (forward.provenance) provenance.push(forward.provenance);
  if (forward.status !== "ok" || forward.quote === null) {
    return {
      status: "error",
      error: {
        code: forward.error?.code ?? "QUOTE_ERROR",
        message: `forward quote failed: ${forward.error?.message ?? "unknown error"}`,
      },
    };
  }

  const reverse = await quoteSnapshot(reversePromise);
  if (reverse.provenance) provenance.push(reverse.provenance);
  if (reverse.status !== "ok") {
    warnings.push(
      `reverse quote unavailable (${reverse.error?.code ?? "unknown"}): exit feasibility reported as insufficient_data`,
    );
  }

  // Volatility from price history → log returns.
  let volatility: VolatilityResult | null = null;
  let referencePrice: number | null = null;
  const history = await historyPromise;
  if (history !== null && history.length > 1) {
    try {
      const returns = computeLogReturns(history as PriceObservation[]);
      if (returns.insufficientData) {
        volatility = {
          ...computeVolatility([], "daily"),
          reason: `insufficient unique observations after dedupe (${returns.dedupedCount} duplicate(s) removed)`,
        };
      } else {
        volatility = computeVolatility(returns.logReturns, "daily");
        referencePrice = history[history.length - 1].price;
      }
    } catch (e) {
      volatility = {
        ...computeVolatility([], "daily"),
        reason: "price history rejected by returns validation",
      };
      if (e instanceof QuantError) {
        warnings.push(`price history rejected by returns validation: ${e.message}`);
      } else {
        throw e;
      }
    }
  } else {
    volatility = {
      ...computeVolatility([], "daily"),
      reason: "price history unavailable or too short for return computation",
    };
    warnings.push("price history unavailable or too short — volatility and reference price reported as insufficient_data");
  }

  // Reference price fallback: live asset price (Jupiter /price/v3) when no series.
  if (referencePrice === null && assetPriceNow !== null) {
    referencePrice = assetPriceNow;
  } else if (referencePrice === null) {
    warnings.push("no reference price available (price series and live price both unavailable) — computed price impact not available");
  }

  // Expected output + execution price.
  const outRaw = forward.quote.outAmount;
  const outUnits = assetDecimals !== null ? Number(outRaw) / 10 ** assetDecimals : null;
  let executionPrice: number | null = null;
  let notionalUsd: number | null = null;

  const swapUsd = forward.quote.swapUsdValue ? Number(forward.quote.swapUsdValue) : Number.NaN;
  if (Number.isFinite(swapUsd) && swapUsd > 0) {
    notionalUsd = swapUsd;
    if (outUnits !== null && outUnits > 0) executionPrice = swapUsd / outUnits;
  } else if (input.side === "buy" && outUnits !== null && outUnits > 0) {
    executionPrice = input.amount / outUnits;
    notionalUsd = input.amount;
  } else {
    warnings.push("notional USD value unavailable (quote.swapUsdValue missing) — USD cost components omitted");
  }

  const priceImpact = analyzePriceImpact({
    providerPriceImpactPct: forward.quote.priceImpactPct,
    executionPrice,
    referencePrice,
  });

  const executionCost = computeExecutionCost({
    priceImpactPct: priceImpact.providerPriceImpactPct,
    notionalValueUsd: notionalUsd,
    solPriceUsd: solPrice,
    platformFee: forward.quote.platformFee ?? null,
  });

  const exitFeasibility = computeExitFeasibility({
    inputAmountRaw: forwardAmountRaw,
    acquiredAmountRaw: forward.quote.outAmount,
    reverseOutAmountRaw: reverse.status === "ok" && reverse.quote ? reverse.quote.outAmount : null,
    reverseQuoteError: reverse.status !== "ok" ? reverse.error?.message ?? null : null,
  });

  // Risk assessment.
  const quoteAgeSeconds =
    forward.provenance !== null
      ? Math.max(0, (Date.parse(providers.nowIso()) - Date.parse(forward.provenance.retrievedAt)) / 1000)
      : null;
  const risk = assessRisk({
    volatilityAnnualized: volatility?.status === "ok" ? volatility.annualizedVol : null,
    priceImpactPct: priceImpact.providerPriceImpactPct,
    exitRoundTripCostPct: exitFeasibility.status === "insufficient_data" ? null : exitFeasibility.roundTripCostPct,
    quoteAgeSeconds,
    routeCount: Array.isArray(forward.quote.routePlan) ? forward.quote.routePlan.length : null,
  });

  const snapshot: SimulationSnapshot = {
    CALC_VERSION: SIMULATION_CALC_VERSION,
    params: { ...input, targetPositionUsd: input.targetPositionUsd ?? null },
    asset: {
      mint: assetMint,
      symbol: null,
      decimals: assetDecimals,
      known: assetDecimals !== null,
    },
    quoteCurrency,
    forwardQuote: forward,
    reverseQuote: reverse,
    expected: {
      outputAmountRaw: outRaw,
      outputAmountUnits: outUnits,
      executionPriceUsd: executionPrice,
      referencePriceUsd: referencePrice,
      notionalValueUsd: notionalUsd,
    },
    priceImpact,
    executionCost,
    exitFeasibility,
    volatility,
    risk,
    provenance,
    warnings,
    simulatedAt: providers.nowIso(),
  };

  return { status: "ok", snapshot };
}

export { VOLATILITY_CALC_VERSION };
