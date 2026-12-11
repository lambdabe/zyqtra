import { describe, expect, it, vi } from "vitest";
import { simulateExecution, type SimulationProviders } from "@/lib/quant/simulate";
import type { JupiterQuote, JupiterProvenance } from "@/lib/providers/jupiter";

const ASSET = "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R"; // RAY (6 decimals)
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

function mkQuote(inputMint: string, outputMint: string, inAmount: string, outAmount: string): JupiterQuote {
  return {
    inputMint,
    outputMint,
    inAmount,
    outAmount,
    swapMode: "ExactIn",
    slippageBps: 50,
    priceImpactPct: "0.0005",
    routePlan: [{ percent: 100 }, { percent: 100 }],
    swapUsdValue: "100.0",
  };
}

const prov = (t: number): JupiterProvenance => ({
  source: "Jupiter",
  endpoint: "https://lite-api.jup.ag/swap/v1/quote",
  retrievedAt: new Date(t).toISOString(),
});

function makeProviders(overrides: Partial<SimulationProviders> = {}, t = 1_700_000_000_000): SimulationProviders {
  return {
    quote: vi.fn(async (p) => ({ quote: mkQuote(p.inputMint, p.outputMint, p.amountRaw, p.inputMint === USDC ? "9900000" : "100000000"), provenance: prov(t) })),
    decimals: vi.fn(async () => 6),
    priceHistory: vi.fn(async () => [
      { timestamp: 1, price: 100 },
      { timestamp: 2, price: 101 },
      { timestamp: 3, price: 102 },
    ]),
    solPriceUsd: vi.fn(async () => 100),
    assetPrice: vi.fn(async () => 102),
    nowIso: vi.fn(() => new Date(t + 5000).toISOString()),
    ...overrides,
  };
}

const baseInput = { mint: ASSET, side: "buy" as const, amount: 100, slippageBps: 50 };

function expectJupError(promise: Promise<unknown>, code: string) {
  return promise.catch((e: unknown) => ({ name: e instanceof Error ? e.name : String(e), message: e instanceof Error ? e.message : "" }));
}

describe("simulateExecution", () => {
  it("valid full simulation: quotes both directions, risk LOW/MODERATE, provenance recorded", async () => {
    const p = makeProviders();
    const r = await simulateExecution(baseInput, p);
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.snapshot.forwardQuote.status).toBe("ok");
    expect(r.snapshot.reverseQuote.status).toBe("ok");
    expect(r.snapshot.provenance).toHaveLength(2);
    expect(r.snapshot.priceImpact?.providerPriceImpactPct).toBeCloseTo(0.0005);
    expect(r.snapshot.expected.outputAmountUnits).toBeCloseTo(9.9, 10);
    expect(r.snapshot.volatility?.status).toBe("ok");
    expect(r.snapshot.risk).not.toBeNull();
    expect(["LOW_CONCERN", "MODERATE_CONCERN", "HIGH_CONCERN"]).toContain(r.snapshot.risk!.state);
  });

  it("invalid input: zero / negative / non-finite amount and bad side", async () => {
    for (const amount of [0, -5, Number.NaN]) {
      const r = await simulateExecution({ ...baseInput, amount }, makeProviders());
      expect(r.status).toBe("invalid_input");
    }
    const r = await simulateExecution({ ...baseInput, side: "swap" as never }, makeProviders());
    expect(r.status).toBe("invalid_input");
  });

  it("missing mint → invalid_input", async () => {
    const r = await simulateExecution({ ...baseInput, mint: undefined }, makeProviders());
    expect(r.status).toBe("invalid_input");
  });

  it("forward quote failure → structured error, no fabricated data", async () => {
    const p = makeProviders({
      quote: vi.fn(async () => {
        throw Object.assign(new Error("Jupiter HTTP 503 on /quote"), { name: "JupiterError" });
      }),
    });
    const r = await simulateExecution(baseInput, p);
    expect(r.status).toBe("error");
    if (r.status === "error") expect(r.error.message).toMatch(/HTTP 503/);
  });

  it("missing reverse quote → exit feasibility insufficient_data + warning", async () => {
    let calls = 0;
    const p = makeProviders({
      quote: vi.fn(async (q) => {
        calls += 1;
        if (calls === 1) return { quote: mkQuote(q.inputMint, q.outputMint, q.amountRaw, "9900000"), provenance: prov(0) };
        throw Object.assign(new Error("reverse timed out"), { name: "JupiterError" });
      }),
    });
    const r = await simulateExecution(baseInput, p);
    if (r.status !== "ok") throw new Error("expected ok");
    expect(r.snapshot.reverseQuote.status).toBe("error");
    expect(r.snapshot.exitFeasibility?.status).toBe("insufficient_data");
    expect(r.snapshot.warnings.some((w) => w.includes("reverse quote unavailable"))).toBe(true);
  });

  it("stale quote (age > 120s) → risk INSUFFICIENT_DATA with stale reason", async () => {
    const p = makeProviders();
    const r = await simulateExecution(baseInput, p);
    if (r.status !== "ok") throw new Error("expected ok");
    // nowIso is t+5000; re-run with now far in the future via providers override
    const stale = makeProviders({ nowIso: vi.fn(() => new Date(1_700_000_000_000 + 600_000).toISOString()) });
    const rs = await simulateExecution(baseInput, stale);
    if (rs.status !== "ok") throw new Error("expected ok");
    expect(rs.snapshot.risk?.state).toBe("INSUFFICIENT_DATA");
    expect(rs.snapshot.risk?.reasons.join(" ")).toMatch(/stale/);
    void expectJupError; void p;
  });

  it("sell leg uses asset decimals; missing decimals → INSUFFICIENT_DATA error", async () => {
    const p = makeProviders();
    const r = await simulateExecution({ ...baseInput, side: "sell", amount: 5 }, p);
    if (r.status !== "ok") throw new Error("expected ok");
    const quoteFn = p.quote as ReturnType<typeof vi.fn>;
    expect(quoteFn.mock.calls[0][0].inputMint).toBe(ASSET);
    expect(quoteFn.mock.calls[0][0].amountRaw).toBe("5000000");

    const noDec = makeProviders({ decimals: vi.fn(async () => null) });
    const r2 = await simulateExecution({ ...baseInput, side: "sell", amount: 5 }, noDec);
    expect(r2.status).toBe("error");
    if (r2.status === "error") expect(r2.error.code).toBe("INSUFFICIENT_DATA");
  });

  it("no price history → volatility insufficient_data with warning, still ok", async () => {
    const p = makeProviders({ priceHistory: vi.fn(async () => null) });
    const r = await simulateExecution(baseInput, p);
    if (r.status !== "ok") throw new Error("expected ok");
    expect(r.snapshot.volatility?.status).toBe("insufficient_data");
    expect(r.snapshot.risk?.state).toBe("INSUFFICIENT_DATA");
    expect(r.snapshot.warnings.some((w) => w.includes("price history unavailable"))).toBe(true);
    expect(r.snapshot.expected.referencePriceUsd).toBe(102); // fallback to live asset price
  });

  it("history rejected by returns validation (zero price) → warning, insufficient_data", async () => {
    const p = makeProviders({
      priceHistory: vi.fn(async () => [
        { timestamp: 1, price: 100 },
        { timestamp: 2, price: 0 },
      ]),
    });
    const r = await simulateExecution(baseInput, p);
    if (r.status !== "ok") throw new Error("expected ok");
    expect(r.snapshot.warnings.some((w) => w.includes("returns validation"))).toBe(true);
    expect(r.snapshot.volatility?.status).toBe("insufficient_data");
  });
});
