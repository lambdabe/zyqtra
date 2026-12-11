import { describe, expect, it } from "vitest";
import { computeVolatility, CALC_VERSION, ANNUALIZATION_FACTORS } from "@/lib/quant/volatility";

describe("computeVolatility", () => {
  it("reports insufficient data with a reason below minSamples", () => {
    const r = computeVolatility([0.1], "daily");
    expect(r.status).toBe("insufficient_data");
    expect(r.stdDev).toBeNull();
    expect(r.reason).toMatch(/insufficient samples/);
  });

  it("annualizes with N=365 for daily", () => {
    const returns = [0.01, -0.01, 0.02, -0.02];
    const r = computeVolatility(returns, "daily");
    expect(r.status).toBe("ok");
    const mean = 0;
    const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / (returns.length - 1);
    expect(r.stdDev).toBeCloseTo(Math.sqrt(variance), 12);
    expect(r.annualizedVol).toBeCloseTo(Math.sqrt(variance) * Math.sqrt(365), 12);
    expect(r.annualizationN).toBe(365);
  });

  it("annualizes with N=8760 for hourly", () => {
    const r = computeVolatility([0.01, -0.01, 0.01, -0.01, 0.01], "hourly");
    expect(r.annualizationN).toBe(8760);
    expect(r.annualizedVol).toBeCloseTo((r.stdDev as number) * Math.sqrt(8760), 12);
  });

  it("exposes documented annualization factors and CALC_VERSION", () => {
    expect(ANNUALIZATION_FACTORS).toEqual({ hourly: 8760, daily: 365 });
    expect(CALC_VERSION).toMatch(/^volatility-v\d+$/);
    expect(computeVolatility([0.01, 0.02], "daily").CALC_VERSION).toBe(CALC_VERSION);
  });

  it("constant returns yield zero volatility", () => {
    const r = computeVolatility([0, 0, 0], "daily");
    expect(r.stdDev).toBe(0);
    expect(r.annualizedVol).toBe(0);
  });
});
