import { describe, expect, it } from "vitest";
import { computeLogReturns, QuantError } from "@/lib/quant/returns";

const obs = (t: number, p: number) => ({ timestamp: t, price: p });

describe("computeLogReturns", () => {
  it("computes positive and negative log returns", () => {
    const r = computeLogReturns([obs(1, 100), obs(2, 110), obs(3, 99)]);
    expect(r.logReturns).toHaveLength(2);
    expect(r.logReturns[0]).toBeCloseTo(Math.log(1.1));
    expect(r.logReturns[1]).toBeCloseTo(Math.log(0.9));
    expect(r.insufficientData).toBe(false);
  });

  it("throws on zero price", () => {
    expect(() => computeLogReturns([obs(1, 0), obs(2, 1)])).toThrow(QuantError);
    expect(() => computeLogReturns([obs(1, 0), obs(2, 1)])).toThrow(/must be > 0/);
  });

  it("throws on negative price", () => {
    expect(() => computeLogReturns([obs(1, 10), obs(2, -3)])).toThrow(/must be > 0/);
  });

  it("throws on missing / non-finite price", () => {
    expect(() => computeLogReturns([obs(1, 10), { timestamp: 2, price: Number.NaN } as never])).toThrow(/not finite/);
    expect(() => computeLogReturns([obs(1, 10), { timestamp: 2, price: undefined } as never])).toThrow(/not finite/);
  });

  it("throws on out-of-order timestamps", () => {
    expect(() => computeLogReturns([obs(5, 10), obs(3, 11)])).toThrow(/out of order/);
  });

  it("dedupes duplicate timestamps (keeps first, counts dropped)", () => {
    const r = computeLogReturns([obs(1, 100), obs(1, 105), obs(2, 110)]);
    expect(r.dedupedCount).toBe(1);
    expect(r.logReturns).toHaveLength(1);
    expect(r.logReturns[0]).toBeCloseTo(Math.log(110 / 100));
  });

  it("returns insufficient_data for a single observation", () => {
    const r = computeLogReturns([obs(1, 100)]);
    expect(r.insufficientData).toBe(true);
    expect(r.logReturns).toHaveLength(0);
  });

  it("handles empty input", () => {
    const r = computeLogReturns([]);
    expect(r.insufficientData).toBe(true);
    expect(() => computeLogReturns(null as never)).toThrow(QuantError);
  });
});
