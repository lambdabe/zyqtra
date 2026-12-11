/**
 * Price impact — two DIFFERENT definitions are tracked separately and never mixed:
 *
 *  1. providerPriceImpactPct: Jupiter's quote `priceImpactPct` (provider-defined
 *     metric; how the pool reserves move against the trade per Jupiter's model).
 *  2. computedPriceImpactPct: |exec − ref| / ref, only computed when an external
 *     reference price is available (e.g. last price of the asset from the price
 *     history series). Measures deviation of the achieved price from that reference.
 *
 * When both exist we also report the raw discrepancy, but never blend or
 * reconcile the two definitions into a single number.
 */

export interface PriceImpactResult {
  providerPriceImpactPct: number | null;
  computedPriceImpactPct: number | null;
  referencePrice: number | null;
  executionPrice: number | null;
  /** |provider − computed| in decimal terms, only when both definitions exist. */
  discrepancyPct: number | null;
  definitions: {
    provider: string;
    computed: string;
  };
  notes: string[];
}

export function parsePriceImpactPct(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.length > 0 && Number.isFinite(Number(raw))) return Number(raw);
  return null;
}

export function analyzePriceImpact(params: {
  providerPriceImpactPct: unknown;
  executionPrice: number | null;
  referencePrice: number | null;
}): PriceImpactResult {
  const provider = parsePriceImpactPct(params.providerPriceImpactPct);
  const notes: string[] = [];

  let computed: number | null = null;
  const { executionPrice, referencePrice } = params;
  if (executionPrice !== null && referencePrice !== null && referencePrice > 0) {
    computed = Math.abs(executionPrice - referencePrice) / referencePrice;
  } else {
    notes.push(
      "computed price impact not available: " +
        (referencePrice === null
          ? "no external reference price"
          : "execution price could not be derived"),
    );
  }

  if (provider === null) {
    notes.push("provider priceImpactPct missing or unparseable in quote response");
  }

  let discrepancy: number | null = null;
  if (provider !== null && computed !== null) {
    discrepancy = Math.abs(provider - computed);
    notes.push(
      "provider and computed values use different definitions and are reported separately, not merged",
    );
  }

  return {
    providerPriceImpactPct: provider,
    computedPriceImpactPct: computed,
    referencePrice,
    executionPrice,
    discrepancyPct: discrepancy,
    definitions: {
      provider: "Jupiter quote priceImpactPct (pool reserve impact, provider-defined)",
      computed: "|exec − ref| / ref versus external reference price",
    },
    notes,
  };
}
