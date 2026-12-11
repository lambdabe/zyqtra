import { describe, expect, it } from "vitest";
import { assessRisk, RISK_CALC_VERSION } from "@/lib/quant/risk";
import { RISK_THRESHOLDS } from "@/config/risk-thresholds";

const healthy = {
  volatilityAnnualized: 0.3,
  priceImpactPct: 0.001,
  exitRoundTripCostPct: 0.005,
  quoteAgeSeconds: 1,
  routeCount: 3,
};

describe("assessRisk", () => {
  it("LOW_CONCERN when all metrics below moderate thresholds", () => {
    const r = assessRisk(healthy);
    expect(r.state).toBe("LOW_CONCERN");
    expect(r.CALC_VERSION).toBe(RISK_CALC_VERSION);
    expect(r.reasons.some((x) => x.includes("within tolerance"))).toBe(true);
  });

  it("MODERATE_CONCERN when any metric breaches moderate", () => {
    const r = assessRisk({ ...healthy, priceImpactPct: 0.02 });
    expect(r.state).toBe("MODERATE_CONCERN");
    expect(r.reasons.some((x) => x.includes("≥ moderate threshold"))).toBe(true);
  });

  it("HIGH_CONCERN dominates when any metric breaches high", () => {
    const r = assessRisk({ ...healthy, volatilityAnnualized: 1.5, priceImpactPct: 0.02 });
    expect(r.state).toBe("HIGH_CONCERN");
  });

  it("thin route depth alone → MODERATE_CONCERN", () => {
    const r = assessRisk({ ...healthy, routeCount: 1 });
    expect(r.state).toBe("MODERATE_CONCERN");
    expect(r.reasons.some((x) => x.includes("routeCount=1"))).toBe(true);
  });

  it("INSUFFICIENT_DATA when volatility missing, with reason", () => {
    const r = assessRisk({ ...healthy, volatilityAnnualized: null });
    expect(r.state).toBe("INSUFFICIENT_DATA");
    expect(r.reasons.some((x) => x.includes("volatility unavailable"))).toBe(true);
  });

  it("INSUFFICIENT_DATA when quote is stale beyond freshness threshold", () => {
    const r = assessRisk({ ...healthy, quoteAgeSeconds: RISK_THRESHOLDS.dataFreshnessSeconds.stale + 60 });
    expect(r.state).toBe("INSUFFICIENT_DATA");
    expect(r.reasons.some((x) => x.includes("stale"))).toBe(true);
  });

  it("INSUFFICIENT_DATA when price impact missing", () => {
    const r = assessRisk({ ...healthy, priceImpactPct: null });
    expect(r.state).toBe("INSUFFICIENT_DATA");
  });

  it("thresholds are overridable and determinism holds", () => {
    const custom = { ...RISK_THRESHOLDS, priceImpactPct: { moderate: 0.0001, high: 0.0005 } };
    const a = assessRisk(healthy, custom);
    const b = assessRisk(healthy, custom);
    expect(a).toEqual(b);
    expect(a.state).toBe("HIGH_CONCERN");
  });
});
