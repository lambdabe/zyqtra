/**
 * Volatility = sample standard deviation of log returns × sqrt(N), where N is
 * the number of periods per year implied by the observation interval:
 *   hourly: N = 24 × 365 = 8760  (crypto trades continuously, no market close)
 *   daily:  N = 365              (crypto trades every calendar day)
 *
 * CALC_VERSION is bumped whenever the estimator or annualization changes.
 */

export const CALC_VERSION = "volatility-v1";

export type Interval = "hourly" | "daily";

export const ANNUALIZATION_FACTORS: Record<Interval, number> = {
  hourly: 8760,
  daily: 365,
};

export interface VolatilityResult {
  CALC_VERSION: string;
  status: "ok" | "insufficient_data";
  interval: Interval;
  /** Sample std dev of log returns (ddof = 1). */
  stdDev: number | null;
  /** stdDev × sqrt(N). */
  annualizedVol: number | null;
  /** Number of return observations used. */
  samples: number;
  /** Annualization factor applied (null when insufficient data). */
  annualizationN: number | null;
  reason?: string;
}

export function computeVolatility(
  logReturns: number[],
  interval: Interval,
  minSamples = 2,
): VolatilityResult {
  const base = {
    CALC_VERSION,
    interval,
    annualizationN: null as number | null,
    stdDev: null as number | null,
    annualizedVol: null as number | null,
  };

  if (!Array.isArray(logReturns)) {
    return { ...base, status: "insufficient_data", samples: 0, reason: "logReturns is not an array" };
  }

  const n = logReturns.length;
  if (n < minSamples) {
    return {
      ...base,
      status: "insufficient_data",
      samples: n,
      reason: `insufficient samples: ${n} return(s) available, ${minSamples} required`,
    };
  }

  const mean = logReturns.reduce((a, b) => a + b, 0) / n;
  const variance = logReturns.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1);
  const stdDev = Math.sqrt(variance);
  const annualizationN = ANNUALIZATION_FACTORS[interval];
  const annualizedVol = stdDev * Math.sqrt(annualizationN);

  return {
    CALC_VERSION,
    status: "ok",
    interval,
    stdDev,
    annualizedVol,
    samples: n,
    annualizationN,
  };
}
