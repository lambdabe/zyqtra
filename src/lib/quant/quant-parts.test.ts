import { describe, expect, it } from "vitest";
import { analyzePriceImpact } from "@/lib/quant/priceImpact";
import { computeExecutionCost } from "@/lib/quant/executionCost";
import { computeExitFeasibility } from "@/lib/quant/exitFeasibility";

describe("price impact", () => {
  it("parses provider impact and computes |exec−ref|/ref", () => {
    const r = analyzePriceImpact({
      providerPriceImpactPct: "0.0006",
      executionPrice: 101,
      referencePrice: 100,
    });
    expect(r.providerPriceImpactPct).toBeCloseTo(0.0006);
    expect(r.computedPriceImpactPct).toBeCloseTo(0.01);
    expect(r.discrepancyPct).toBeCloseTo(Math.abs(0.0006 - 0.01));
  });

  it("keeps definitions separate; no reference → computed null with note", () => {
    const r = analyzePriceImpact({ providerPriceImpactPct: "0.001", executionPrice: null, referencePrice: null });
    expect(r.computedPriceImpactPct).toBeNull();
    expect(r.discrepancyPct).toBeNull();
    expect(r.notes.some((n) => n.includes("reference price"))).toBe(true);
  });

  it("flags unparseable provider value", () => {
    const r = analyzePriceImpact({ providerPriceImpactPct: "garbage", executionPrice: 100, referencePrice: 100 });
    expect(r.providerPriceImpactPct).toBeNull();
    expect(r.notes.some((n) => n.includes("priceImpactPct"))).toBe(true);
  });
});

describe("execution cost — components disjoint, no double counting", () => {
  it("sums impact + network + platform exactly once each", () => {
    const r = computeExecutionCost({
      priceImpactPct: 0.01,
      notionalValueUsd: 1000,
      solPriceUsd: 100,
      networkFeeLamports: 5000,
      platformFee: { feeBps: 10 },
    });
    const impact = 0.01 * 1000; // 10
    const network = (5000 / 1e9) * 100; // 0.0005
    const platform = (10 / 10000) * 1000; // 1
    expect(r.totalCostUsd).toBeCloseTo(impact + network + platform, 12);
    expect(r.totalCostPctOfNotional).toBeCloseTo((impact + network + platform) / 1000, 12);
  });

  it("treats missing platformFee as zero with a note", () => {
    const r = computeExecutionCost({ priceImpactPct: 0.01, notionalValueUsd: 1000, solPriceUsd: 100, platformFee: null });
    expect(r.totalCostUsd).toBeCloseTo(10 + (5000 / 1e9) * 100, 12);
    expect(r.notes.some((n) => n.includes("platformFee"))).toBe(true);
  });

  it("omits USD components when notional unavailable", () => {
    const r = computeExecutionCost({ priceImpactPct: 0.01, notionalValueUsd: null, solPriceUsd: 100, platformFee: null });
    expect(r.totalCostUsd).toBeCloseTo((5000 / 1e9) * 100, 12);
    expect(r.totalCostPctOfNotional).toBeNull();
    expect(r.notes.some((n) => n.includes("notional"))).toBe(true);
  });
});

describe("exit feasibility", () => {
  it("feasible when round-trip loss small", () => {
    const r = computeExitFeasibility({ inputAmountRaw: "100000000", acquiredAmountRaw: "5000", reverseOutAmountRaw: "99950000" });
    expect(r.status).toBe("feasible");
    expect(r.roundTripCostPct).toBeCloseTo(0.0005, 10);
  });

  it("marginal and infeasible bands use configured thresholds", () => {
    const marginal = computeExitFeasibility({ inputAmountRaw: "100000", acquiredAmountRaw: "1", reverseOutAmountRaw: "97000" });
    expect(marginal.status).toBe("marginal");
    const infeasible = computeExitFeasibility({ inputAmountRaw: "100000", acquiredAmountRaw: "1", reverseOutAmountRaw: "80000" });
    expect(infeasible.status).toBe("infeasible");
  });

  it("missing reverse quote → insufficient_data with reason", () => {
    const r = computeExitFeasibility({
      inputAmountRaw: "100",
      acquiredAmountRaw: "1",
      reverseOutAmountRaw: null,
      reverseQuoteError: "HTTP_ERROR: jup down",
    });
    expect(r.status).toBe("insufficient_data");
    expect(r.reasons.join(" ")).toMatch(/jup down/);
    expect(r.roundTripCostPct).toBeNull();
  });

  it("non-finite raw amounts → insufficient_data", () => {
    const r = computeExitFeasibility({ inputAmountRaw: "NaN", acquiredAmountRaw: "1", reverseOutAmountRaw: "1" });
    expect(r.status).toBe("insufficient_data");
  });
});
