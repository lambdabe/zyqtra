export const RISK_THRESHOLDS = {
  /** Jupiter provider-defined price impact as a decimal fraction (0.01 = 1%). */
  priceImpactPct: { moderate: 0.01, high: 0.05 },
  /** Annualized volatility (decimal). */
  volatilityAnnualized: { moderate: 0.6, high: 1.2 },
  /** Estimated round-trip exit cost as a decimal fraction of input. */
  exitRoundTripCostPct: { moderate: 0.02, high: 0.08 },
  /** Quote older than this is considered stale (seconds). */
  dataFreshnessSeconds: { stale: 120 },
  /** Minimum route hops expected in a healthy Jupiter route. */
  minRouteCount: 2,
} as const;

/** Writable shape so callers/tests can override thresholds. */
export interface RiskThresholdsShape {
  priceImpactPct: { moderate: number; high: number };
  volatilityAnnualized: { moderate: number; high: number };
  exitRoundTripCostPct: { moderate: number; high: number };
  dataFreshnessSeconds: { stale: number };
  minRouteCount: number;
}

export type RiskThresholds = RiskThresholdsShape;
