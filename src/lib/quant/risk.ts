/**
 * Deterministic rule-based risk engine. No randomness, no ML — pure threshold
 * comparison so the same inputs always produce the same classification.
 *
 * States:
 *   HIGH_CONCERN      — any metric at/above its high threshold
 *   MODERATE_CONCERN  — no high breach, at least one moderate breach (or thin route depth)
 *   LOW_CONCERN       — all metrics below moderate thresholds
 *   INSUFFICIENT_DATA — core inputs missing, or quote data stale
 */

import { RISK_THRESHOLDS, type RiskThresholds } from "@/config/risk-thresholds";

export const RISK_CALC_VERSION = "risk-v1";

export type RiskState = "LOW_CONCERN" | "MODERATE_CONCERN" | "HIGH_CONCERN" | "INSUFFICIENT_DATA";

export interface RiskInput {
  volatilityAnnualized: number | null;
  priceImpactPct: number | null;
  exitRoundTripCostPct: number | null;
  /** Age of the quote at assessment time, seconds. */
  quoteAgeSeconds: number | null;
  /** Number of hops in the Jupiter routePlan. */
  routeCount: number | null;
}

export interface RiskAssessment {
  CALC_VERSION: typeof RISK_CALC_VERSION;
  state: RiskState;
  /** One entry per metric evaluated, including the threshold values used. */
  reasons: string[];
}

interface Band {
  metric: string;
  value: number;
  moderate: number;
  high: number;
  state: "moderate" | "high" | "ok";
}

function band(metric: string, value: number | null, thresholds: RiskThresholds): Band | null {
  if (value === null || !Number.isFinite(value)) return null;
  const thresholdsFor = (() => {
    switch (metric) {
      case "priceImpactPct":
        return thresholds.priceImpactPct;
      case "volatilityAnnualized":
        return thresholds.volatilityAnnualized;
      default:
        return thresholds.exitRoundTripCostPct;
    }
  })();
  const state = value >= thresholdsFor.high ? "high" : value >= thresholdsFor.moderate ? "moderate" : "ok";
  return { metric, value, moderate: thresholdsFor.moderate, high: thresholdsFor.high, state };
}

export function assessRisk(input: RiskInput, thresholds: RiskThresholds = RISK_THRESHOLDS): RiskAssessment {
  const reasons: string[] = [];
  const fmt = (v: number) => (v >= 0.0001 ? v.toPrecision(4) : v.toExponential(3));

  // INSUFFICIENT_DATA gates first.
  if (input.volatilityAnnualized === null) {
    reasons.push(
      `volatility unavailable (needs ≥2 return observations; thresholds moderate=${thresholds.volatilityAnnualized.moderate}, high=${thresholds.volatilityAnnualized.high})`,
    );
  }
  if (input.priceImpactPct === null) {
    reasons.push(
      `price impact unavailable from quote (thresholds moderate=${thresholds.priceImpactPct.moderate}, high=${thresholds.priceImpactPct.high})`,
    );
  }
  if (
    input.quoteAgeSeconds === null ||
    input.quoteAgeSeconds > thresholds.dataFreshnessSeconds.stale
  ) {
    reasons.push(
      `quote data ${input.quoteAgeSeconds === null ? "age unknown" : `stale: age ${input.quoteAgeSeconds.toFixed(0)}s`} — freshness threshold ${thresholds.dataFreshnessSeconds.stale}s`,
    );
  }
  if (reasons.length > 0) {
    return { CALC_VERSION: RISK_CALC_VERSION, state: "INSUFFICIENT_DATA", reasons };
  }

  const bands = [
    band("priceImpactPct", input.priceImpactPct, thresholds),
    band("volatilityAnnualized", input.volatilityAnnualized, thresholds),
    band("exitRoundTripCostPct", input.exitRoundTripCostPct, thresholds),
  ].filter((b): b is Band => b !== null);

  const hasHigh = bands.some((b) => b.state === "high");
  for (const b of bands) {
    const clause =
      b.state === "ok"
        ? `< moderate threshold ${fmt(b.moderate)} (high ${fmt(b.high)}) — within tolerance`
        : `≥ ${b.state} threshold ${fmt(b.state === "high" ? b.high : b.moderate)} (moderate ${fmt(b.moderate)}, high ${fmt(b.high)})`;
    reasons.push(`${b.metric}=${fmt(b.value)} ${clause}`);
  }
  const thinRoute =
    input.routeCount !== null && input.routeCount < thresholds.minRouteCount;
  if (input.routeCount === null) {
    reasons.push(`route count unknown (minimum healthy ${thresholds.minRouteCount})`);
  } else if (thinRoute) {
    reasons.push(
      `routeCount=${input.routeCount} below minimum healthy ${thresholds.minRouteCount} — thin route depth, treated as moderate concern`,
    );
  }

  let state: RiskState;
  if (hasHigh) state = "HIGH_CONCERN";
  else if (bands.some((b) => b.state === "moderate") || thinRoute) state = "MODERATE_CONCERN";
  else state = "LOW_CONCERN";

  return { CALC_VERSION: RISK_CALC_VERSION, state, reasons };
}
