import { NextResponse } from "next/server";
import { z } from "zod";

/**
 * Deterministic 14-section trade brief built from an execution-simulation
 * snapshot. No new data is fetched; every missing field is rendered as an
 * explicit gap, preserving inputs, CALC_VERSIONs, provenance and warnings.
 */

const InputSchema = z.object({
  snapshot: z.record(z.string(), z.unknown()),
  params: z.record(z.string(), z.unknown()).optional(),
  notes: z.array(z.string()).optional(),
});

type Section = {
  n: number;
  title: string;
  status: "ok" | "insufficient_data" | "not_applicable";
  lines: string[];
};

const fmt = (v: unknown, suffix = "", digits = 4): string => {
  const n = Number(v);
  if (!Number.isFinite(n)) return "— unavailable";
  if (Math.abs(n) >= 1e-6 && Math.abs(n) < 1e15) return `${n.toPrecision(8).replace(/\.?0+$/, "")}${suffix}`;
  return `${n.toExponential(3)}${suffix}`;
};

const pct = (v: unknown): string => {
  const n = Number(v);
  return Number.isFinite(n) ? `${(n * 100).toPrecision(6).replace(/\.?0+$/, "")}%` : "— unavailable";
};

function buildSections(snap: Record<string, unknown>, params: Record<string, unknown> | null, notes: string[]): Section[] {
  const sections: Section[] = [];
  const push = (title: string, status: Section["status"], lines: string[]) =>
    sections.push({ n: sections.length + 1, title, status, lines });

  const asset = (snap.asset ?? {}) as Record<string, unknown>;
  const fwd = (snap.forwardQuote ?? {}) as Record<string, unknown>;
  const rev = (snap.reverseQuote ?? {}) as Record<string, unknown>;
  const fwdQuote = (fwd.quote ?? null) as Record<string, unknown> | null;
  const revQuote = (rev.quote ?? null) as Record<string, unknown> | null;
  const expected = (snap.expected ?? {}) as Record<string, unknown>;
  const impact = (snap.priceImpact ?? null) as Record<string, unknown> | null;
  const cost = (snap.executionCost ?? null) as Record<string, unknown> | null;
  const exitF = (snap.exitFeasibility ?? null) as Record<string, unknown> | null;
  const vol = (snap.volatility ?? null) as Record<string, unknown> | null;
  const risk = (snap.risk ?? null) as Record<string, unknown> | null;
  const warnings = (snap.warnings ?? []) as string[];

  push(
    "1. Overview",
    "ok",
    [
      `Snapshot CALC_VERSION: ${String(snap.CALC_VERSION ?? "unknown")}`,
      `Simulated at: ${String(snap.simulatedAt ?? "unknown")}`,
      `Side: ${String(params?.side ?? "unknown")}, amount: ${String(params?.amount ?? "unknown")}`,
      `Risk state: ${risk ? String(risk.state) : "not assessed"}`,
      ...(notes.length > 0 ? notes.map((n) => `Note: ${n}`) : []),
    ],
  );

  push(
    "2. Asset",
    asset.decimals != null ? "ok" : "insufficient_data",
    [
      `Mint: ${String(asset.mint ?? "unknown")}`,
      `Symbol: ${String(asset.symbol ?? "unknown (not in token mappings)")}`,
      `Decimals: ${asset.decimals != null ? String(asset.decimals) : "unavailable"}`,
      `Known token metadata: ${asset.known ? "yes" : "no"}`,
    ],
  );

  push(
    "3. Request Parameters",
    "ok",
    Object.entries(params ?? {}).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`),
  );

  push(
    "4. Reference Price",
    expected.referencePriceUsd != null ? "ok" : "insufficient_data",
    [
      `Reference price (last history observation): ${fmt(expected.referencePriceUsd, " USD")}`,
      `Execution price achieved by quote: ${fmt(expected.executionPriceUsd, " USD")}`,
    ],
  );

  push(
    "5. Forward Quote",
    fwdQuote ? "ok" : "insufficient_data",
    fwdQuote
      ? [
          `Route: ${String(fwdQuote.swapMode ?? "?")} via ${Array.isArray(fwdQuote.routePlan) ? `${(fwdQuote.routePlan as unknown[]).length} hop(s)` : "unknown"}`,
          `In: ${String(fwdQuote.inAmount ?? "?")} → Out: ${String(fwdQuote.outAmount ?? "?")} (raw units)`,
          `Slippage tolerance: ${String(fwdQuote.slippageBps ?? "?")} bps`,
          `Retrieved at: ${String((fwd.provenance as Record<string, unknown> | undefined)?.retrievedAt ?? "unknown")}`,
        ]
      : [fwd.error ? `Quote error: ${String((fwd.error as Record<string, unknown>).code)} — ${String((fwd.error as Record<string, unknown>).message)}` : "no forward quote"],
  );

  push(
    "6. Expected Execution",
    expected.outputAmountRaw != null ? "ok" : "insufficient_data",
    [
      `Expected output: ${fmt(expected.outputAmountUnits, " units")} (${String(expected.outputAmountRaw ?? "?")} raw)`,
      `Notional USD value: ${fmt(expected.notionalValueUsd, " USD")}`,
    ],
  );

  push(
    "7. Price Impact",
    impact && impact.providerPriceImpactPct != null ? "ok" : "insufficient_data",
    impact
      ? [
          `Provider (Jupiter) price impact: ${pct(impact.providerPriceImpactPct)} — definition: ${String(impact.definitions && (impact.definitions as Record<string, unknown>).provider)}`,
          `Computed |exec−ref|/ref: ${impact.computedPriceImpactPct != null ? pct(impact.computedPriceImpactPct) : "unavailable (no reference price)"}`,
          `Definitions are reported separately and never merged.`,
          ...((impact.notes ?? []) as string[]),
        ]
      : ["price impact analysis missing from snapshot"],
  );

  push(
    "8. Execution Cost Breakdown",
    cost ? "ok" : "insufficient_data",
    cost
      ? [
          ...((cost.components ?? []) as Array<Record<string, unknown>>).map(
            (c) => `${String(c.label)}: ${c.value != null ? fmt(c.value, " USD") : "unavailable"} (${String(c.source)})`,
          ),
          `Total: ${fmt(cost.totalCostUsd, " USD")} (${cost.totalCostPctOfNotional != null ? pct(cost.totalCostPctOfNotional) : "% of notional unavailable"})`,
          ...((cost.notes ?? []) as string[]),
        ]
      : ["execution cost analysis missing from snapshot"],
  );

  push(
    "9. Reverse Quote & Exit",
    revQuote ? "ok" : "insufficient_data",
    revQuote
      ? [
          `Reverse out (raw): ${String(revQuote.outAmount ?? "?")}`,
          `Retrieved at: ${String((rev.provenance as Record<string, unknown> | undefined)?.retrievedAt ?? "unknown")}`,
        ]
      : [rev.error ? `Reverse quote error: ${String((rev.error as Record<string, unknown>).code)} — ${String((rev.error as Record<string, unknown>).message)}` : "no reverse quote — exit cost not verifiable"],
  );

  push(
    "10. Exit Feasibility",
    exitF ? (exitF.status === "insufficient_data" ? "insufficient_data" : "ok") : "insufficient_data",
    exitF
      ? [
          `Status: ${String(exitF.status)}`,
          `Round-trip cost: ${exitF.roundTripCostPct != null ? pct(exitF.roundTripCostPct) : "unavailable"}`,
          ...((exitF.reasons ?? []) as string[]),
        ]
      : ["exit feasibility analysis missing from snapshot"],
  );

  push(
    "11. Volatility",
    vol && vol.status === "ok" ? "ok" : "insufficient_data",
    vol
      ? [
          `Status: ${String(vol.status)}`,
          `Annualized (${String(vol.interval ?? "?")}, N=${String(vol.annualizationN ?? "n/a")}): ${vol.annualizedVol != null ? pct(vol.annualizedVol) : "unavailable"}`,
          `Samples: ${String(vol.samples ?? 0)} — CALC_VERSION: ${String(vol.CALC_VERSION ?? "unknown")}`,
          ...(vol.reason ? [String(vol.reason)] : []),
        ]
      : ["volatility analysis missing from snapshot"],
  );

  push(
    "12. Risk Classification",
    risk ? "ok" : "insufficient_data",
    risk
      ? [
          `State: ${String(risk.state)} — CALC_VERSION: ${String(risk.CALC_VERSION ?? "unknown")}`,
          ...((risk.reasons ?? []) as string[]),
        ]
      : ["risk assessment missing from snapshot"],
  );

  push(
    "13. Provenance & Data Freshness",
    "ok",
    ((snap.provenance ?? []) as Array<Record<string, unknown>>).map(
      (p) => `${String(p.source)} @ ${String(p.endpoint)} retrieved ${String(p.retrievedAt)}`,
    ),
  );

  push(
    "14. Warnings & Limitations",
    warnings.length > 0 ? "ok" : "ok",
    warnings.length > 0 ? warnings : ["No warnings recorded in snapshot."],
  );

  return sections;
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, errors: ["request body is not valid JSON"] }, { status: 400 });
  }

  const parsed = InputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) },
      { status: 400 },
    );
  }

  const { snapshot, params: rawParams, notes = [] } = parsed.data;
  const params = rawParams ?? (snapshot.params as Record<string, unknown> | undefined) ?? {};

  const sections = buildSections(snapshot, params, notes);

  return NextResponse.json({
    ok: true,
    brief: {
      title: "ZYQTRA Trade Brief",
      CALC_VERSIONS: {
        snapshot: snapshot.CALC_VERSION ?? "unknown",
        volatility: (snapshot.volatility as Record<string, unknown> | undefined)?.CALC_VERSION ?? "unknown",
        risk: (snapshot.risk as Record<string, unknown> | undefined)?.CALC_VERSION ?? "unknown",
        exitFeasibility: (snapshot.exitFeasibility as Record<string, unknown> | undefined)?.CALC_VERSION ?? "unknown",
      },
      params,
      simulatedAt: snapshot.simulatedAt ?? null,
      generatedAt: new Date().toISOString(),
      sections,
      warnings: snapshot.warnings ?? [],
      provenance: snapshot.provenance ?? [],
    },
  });
}
