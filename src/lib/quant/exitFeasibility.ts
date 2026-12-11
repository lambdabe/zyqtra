/**
 * Exit feasibility: quote the acquired amount back to the quote currency
 * (reverse leg) and compare against the original input amount. A missing
 * reverse quote is reported as insufficient_data — never silently assumed.
 */

import { RISK_THRESHOLDS } from "@/config/risk-thresholds";

export const CALC_VERSION = "exit-feasibility-v1";

export type ExitFeasibilityStatus = "feasible" | "marginal" | "infeasible" | "insufficient_data";

export interface ExitFeasibilityInput {
  /** Raw input amount on the forward leg (quote-currency raw units). */
  inputAmountRaw: string | null;
  /** Raw acquired amount on the forward leg (asset raw units). */
  acquiredAmountRaw: string | null;
  /** Reverse-quote outAmount (quote-currency raw units), or null when missing. */
  reverseOutAmountRaw: string | null;
  /** Reason the reverse quote is missing, when it is. */
  reverseQuoteError?: string | null;
}

export interface ExitFeasibilityResult {
  CALC_VERSION: string;
  status: ExitFeasibilityStatus;
  /** (input − reverseOut) / input as a decimal, or null. */
  roundTripCostPct: number | null;
  reasons: string[];
}

export function computeExitFeasibility(input: ExitFeasibilityInput): ExitFeasibilityResult {
  const base = { CALC_VERSION, reasons: [] as string[] };

  if (
    input.inputAmountRaw === null ||
    input.acquiredAmountRaw === null ||
    input.reverseOutAmountRaw === null
  ) {
    const missing: string[] = [];
    if (input.reverseOutAmountRaw === null)
      missing.push(input.reverseQuoteError ?? "reverse quote unavailable");
    if (input.inputAmountRaw === null) missing.push("forward input amount missing");
    if (input.acquiredAmountRaw === null) missing.push("forward acquired amount missing");
    return { ...base, status: "insufficient_data", roundTripCostPct: null, reasons: missing };
  }

  const inputAmt = Number(input.inputAmountRaw);
  const reverseOut = Number(input.reverseOutAmountRaw);
  if (!Number.isFinite(inputAmt) || !Number.isFinite(reverseOut)) {
    return {
      ...base,
      status: "insufficient_data",
      roundTripCostPct: null,
      reasons: ["reverse-quote amounts are not finite numbers"],
    };
  }
  if (inputAmt <= 0) {
    return {
      ...base,
      status: "insufficient_data",
      roundTripCostPct: null,
      reasons: ["forward input amount must be positive"],
    };
  }

  const roundTripCostPct = (inputAmt - reverseOut) / inputAmt;
  const t = RISK_THRESHOLDS.exitRoundTripCostPct;
  let status: ExitFeasibilityStatus;
  const reasons = [
    `round-trip cost ${(roundTripCostPct * 100).toFixed(4)}% vs thresholds: marginal ≤ ${(t.moderate * 100).toFixed(2)}%, infeasible > ${(t.high * 100).toFixed(2)}%`,
  ];
  if (roundTripCostPct <= t.moderate) status = "feasible";
  else if (roundTripCostPct <= t.high) status = "marginal";
  else status = "infeasible";

  return { CALC_VERSION, status, roundTripCostPct, reasons };
}
