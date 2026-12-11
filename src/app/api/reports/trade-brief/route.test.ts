import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/reports/trade-brief/route";

const snapshot = {
  CALC_VERSION: "execution-sim-v1",
  simulatedAt: "2026-01-01T00:00:00.000Z",
  asset: { mint: "MINT", decimals: 6, known: true },
  params: { side: "buy", amount: 100, slippageBps: 50 },
  forwardQuote: { status: "ok", quote: { inAmount: "100", outAmount: "50", slippageBps: 50, swapMode: "ExactIn", routePlan: [1, 2] }, provenance: { source: "Jupiter", endpoint: "x", retrievedAt: "t0" } },
  reverseQuote: { status: "error", error: { code: "JupiterError", message: "down" } },
  expected: { outputAmountRaw: "50", outputAmountUnits: 50, executionPriceUsd: 2, referencePriceUsd: null, notionalValueUsd: 100 },
  priceImpact: { providerPriceImpactPct: 0.001, computedPriceImpactPct: null, definitions: { provider: "p", computed: "c" }, notes: ["no reference"] },
  executionCost: { components: [{ label: "Price impact", value: 0.1, unit: "usd", source: "s" }], totalCostUsd: 0.1, totalCostPctOfNotional: 0.001, notes: [] },
  exitFeasibility: { CALC_VERSION: "exit-feasibility-v1", status: "insufficient_data", roundTripCostPct: null, reasons: ["reverse quote unavailable"] },
  volatility: { CALC_VERSION: "volatility-v1", status: "insufficient_data", interval: "daily", samples: 0, reason: "no history" },
  risk: { CALC_VERSION: "risk-v1", state: "INSUFFICIENT_DATA", reasons: ["volatility unavailable"] },
  provenance: [{ source: "Jupiter", endpoint: "x", retrievedAt: "t0" }],
  warnings: ["w1"],
};

describe("POST /api/reports/trade-brief", () => {
  it("deterministic: identical input → identical sections; 14 sections; gaps preserved", async () => {
    const req = () => new Request("http://x", { method: "POST", body: JSON.stringify({ snapshot }) });
    const r1 = await POST(req());
    const r2 = await POST(req());
    const b1 = (await r1.json()).brief;
    const b2 = (await r2.json()).brief;
    expect(b1.sections).toEqual(b2.sections);
    expect(b1.sections).toHaveLength(14);
    const exit = b1.sections.find((s: { title: string }) => s.title.startsWith("10."));
    expect(exit.status).toBe("insufficient_data");
    expect(exit.lines.join(" ")).toMatch(/reverse quote unavailable/);
    const vol = b1.sections.find((s: { title: string }) => s.title.startsWith("11."));
    expect(vol.lines.join(" ")).toMatch(/no history/);
    expect(b1.CALC_VERSIONS.snapshot).toBe("execution-sim-v1");
    expect(b1.warnings).toEqual(["w1"]);
  });

  it("invalid body → 400 with errors", async () => {
    const r = await POST(new Request("http://x", { method: "POST", body: "not json" }));
    expect(r.status).toBe(400);
  });
});
