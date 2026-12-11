/**
 * Log returns over a series of price observations.
 *
 * Validation contract (fails loudly, never silently fabricates):
 *  - every price must be finite and strictly positive
 *  - every timestamp must be a finite integer
 *  - observations must arrive ordered ascending by timestamp
 *  - exact-duplicate timestamps are deduplicated (first occurrence kept, later ones dropped and counted)
 *  - at least 2 unique observations are required to produce a return
 */

export interface PriceObservation {
  timestamp: number;
  price: number;
}

export interface LogReturnsResult {
  /** ln(p_t / p_{t-1}) per consecutive observation pair. */
  logReturns: number[];
  /** Timestamps actually used, in order (deduplicated). */
  timestamps: number[];
  /** Number of observations dropped because of duplicated timestamps. */
  dedupedCount: number;
  /** True when fewer than 2 unique observations remained. */
  insufficientData: boolean;
}

export class QuantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QuantError";
  }
}

export function computeLogReturns(observations: PriceObservation[]): LogReturnsResult {
  if (!Array.isArray(observations)) {
    throw new QuantError("observations must be an array of {timestamp, price}");
  }

  // Dedupe exact-duplicate timestamps first (keep first occurrence).
  const seen = new Set<number>();
  const cleaned: PriceObservation[] = [];
  let dedupedCount = 0;
  for (const obs of observations) {
    if (!Number.isFinite(obs.timestamp)) {
      throw new QuantError(`invalid timestamp: ${String(obs.timestamp)} is not finite`);
    }
    if (!Number.isFinite(obs.price)) {
      throw new QuantError(`missing or invalid observation: price at t=${obs.timestamp} is not finite`);
    }
    if (obs.price <= 0) {
      throw new QuantError(`invalid price at t=${obs.timestamp}: ${obs.price} (must be > 0)`);
    }
    if (seen.has(obs.timestamp)) {
      dedupedCount += 1;
      continue;
    }
    seen.add(obs.timestamp);
    cleaned.push(obs);
  }

  // Order check AFTER dedupe so duplicates don't trip the ordering rule.
  for (let i = 1; i < cleaned.length; i += 1) {
    if (cleaned[i].timestamp < cleaned[i - 1].timestamp) {
      throw new QuantError(
        `observations are out of order: t=${cleaned[i].timestamp} follows t=${cleaned[i - 1].timestamp}`,
      );
    }
  }

  if (cleaned.length < 2) {
    return { logReturns: [], timestamps: cleaned.map((o) => o.timestamp), dedupedCount, insufficientData: true };
  }

  const logReturns: number[] = [];
  for (let i = 1; i < cleaned.length; i += 1) {
    logReturns.push(Math.log(cleaned[i].price / cleaned[i - 1].price));
  }

  return {
    logReturns,
    timestamps: cleaned.map((o) => o.timestamp),
    dedupedCount,
    insufficientData: false,
  };
}
