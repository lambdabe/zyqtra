/**
 * Execution cost decomposition. The three components are disjoint by
 * construction so nothing is double counted:
 *   - price impact: Jupiter's provider-defined priceImpactPct × notional
 *   - network fee:  flat Solana fee estimate in lamports × SOL price
 *   - platform fee: quote.platformFee (Jupiter fee account), usually null
 * Total = impact + network + platform. Slippage tolerance is NOT a cost
 * component (it's uncertainty, not spend).
 */

export interface ExecutionCostInput {
  /** Provider price impact as a decimal, or null when unavailable. */
  priceImpactPct: number | null;
  /** USD notional of the trade, or null when unavailable. */
  notionalValueUsd: number | null;
  /** Solana network fee estimate in lamports. Default 5000 (base fee). */
  networkFeeLamports?: number | null;
  /** SOL/USD price used to price the network fee, or null. */
  solPriceUsd: number | null;
  /** quote.platformFee value from Jupiter (null on most routes). */
  platformFee?: unknown;
}

export interface CostComponent {
  label: string;
  value: number | null;
  unit: "usd";
  source: string;
}

export interface ExecutionCostResult {
  components: CostComponent[];
  totalCostUsd: number | null;
  /** Total as a fraction of notional, or null when notional unavailable. */
  totalCostPctOfNotional: number | null;
  notes: string[];
}

export function computeExecutionCost(input: ExecutionCostInput): ExecutionCostResult {
  const notes: string[] = [];
  const components: CostComponent[] = [];

  // 1. Price impact component (provider definition).
  const impactUsd =
    input.priceImpactPct !== null && input.notionalValueUsd !== null
      ? input.priceImpactPct * input.notionalValueUsd
      : null;
  if (input.priceImpactPct === null) notes.push("price impact unavailable in quote — component omitted");
  if (input.notionalValueUsd === null) notes.push("notional value unavailable — USD components omitted");
  components.push({
    label: "Price impact",
    value: impactUsd,
    unit: "usd",
    source: "Jupiter priceImpactPct × notional",
  });

  // 2. Network fee component.
  const lamports = input.networkFeeLamports ?? 5000;
  const networkUsd = input.solPriceUsd !== null ? (lamports / 1e9) * input.solPriceUsd : null;
  components.push({
    label: "Network fee (est.)",
    value: networkUsd,
    unit: "usd",
    source: `${lamports} lamports × SOL/USD`,
  });

  // 3. Platform fee component (from quote, not inferred).
  const pf = input.platformFee as { feeAmount?: string; feeBps?: number } | null | undefined;
  const platformPct = typeof pf?.feeBps === "number" ? pf.feeBps / 10000 : null;
  const platformUsd =
    platformPct !== null && input.notionalValueUsd !== null ? platformPct * input.notionalValueUsd : null;
  if (pf == null) notes.push("quote.platformFee is null — no platform fee charged on this route");
  components.push({
    label: "Platform fee",
    value: platformUsd,
    unit: "usd",
    source: "quote.platformFee (feeBps × notional)",
  });

  const total = components.reduce<number | null>(
    (acc, c) => (c.value === null ? acc : (acc ?? 0) + c.value),
    null,
  );
  const totalPct =
    total !== null && input.notionalValueUsd !== null && input.notionalValueUsd > 0
      ? total / input.notionalValueUsd
      : null;

  return {
    components,
    totalCostUsd: total,
    totalCostPctOfNotional: totalPct,
    notes,
  };
}
