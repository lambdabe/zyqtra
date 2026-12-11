"use client";

import { useMemo, useState } from "react";
import COINGECKO from "@/config/coingecko.json";
import { Panel, RiskStateBadge, StateMessage, ProvenanceRow, fmtUsd, fmtPct, fmtNum } from "@/components/execution/panels";
import { cn } from "@/lib/utils";

const SOLANA_TOKENS = (COINGECKO as Array<{ coingeckoId: string; symbol: string; name: string; solanaMint: string | null }>).filter(
  (t) => t.solanaMint !== null,
);

interface QuoteSide {
  status: string;
  quote: Record<string, unknown> | null;
  provenance: { source: string; endpoint: string; retrievedAt: string } | null;
  error: { code: string; message: string } | null;
}

interface SimResponse {
  ok: boolean;
  asset?: { mint: string; symbol: string | null; decimals: number | null };
  snapshot?: Record<string, unknown>;
  errors?: string[];
  error?: { code: string; message: string };
}

const LOCALSTORAGE_KEY = "zyqtra:last-simulation";

export default function ExecutionPage() {
  const [assetId, setAssetId] = useState(SOLANA_TOKENS[0]?.coingeckoId ?? "");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [amount, setAmount] = useState("");
  const [slippage, setSlippage] = useState("0.5");
  const [targetPositionUsd, setTargetPositionUsd] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SimResponse | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);

  const amountUnit = side === "buy" ? "USD (quote currency)" : "token units";

  const validate = (): string | null => {
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) return `Amount must be a positive number in ${amountUnit}.`;
    const slip = Number(slippage);
    if (!Number.isFinite(slip) || slip < 0 || slip > 10) return "Slippage tolerance must be between 0 and 10 (%).";
    if (targetPositionUsd !== "" && (!Number.isFinite(Number(targetPositionUsd)) || Number(targetPositionUsd) <= 0))
      return "Target position (optional) must be a positive USD amount.";
    return null;
  };

  const submit = async () => {
    const err = validate();
    setClientError(err);
    if (err) return;
    setLoading(true);
    setResult(null);
    try {
      const body: Record<string, unknown> = {
        coingeckoId: assetId,
        side,
        amount: Number(amount),
        slippageBps: Math.round(Number(slippage) * 100),
      };
      if (targetPositionUsd !== "") body.targetPositionUsd = Number(targetPositionUsd);
      const res = await fetch("/api/execution/simulate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as SimResponse;
      setResult(data);
      if (data.ok && data.snapshot) {
        try {
          localStorage.setItem(
            LOCALSTORAGE_KEY,
            JSON.stringify({ snapshot: data.snapshot, params: body, asset: data.asset, savedAt: new Date().toISOString() }),
          );
        } catch {
          /* storage unavailable — non-fatal */
        }
      }
    } catch (e) {
      setResult({ ok: false, errors: [String(e)] });
    } finally {
      setLoading(false);
    }
  };

  const snap = result?.snapshot ?? null;
  const expected = useMemo(() => (snap?.expected ?? {}) as Record<string, unknown>, [snap]);
  const impact = useMemo(() => (snap?.priceImpact ?? null) as Record<string, unknown> | null, [snap]);
  const cost = useMemo(() => (snap?.executionCost ?? null) as Record<string, unknown> | null, [snap]);
  const exitF = useMemo(() => (snap?.exitFeasibility ?? null) as Record<string, unknown> | null, [snap]);
  const vol = useMemo(() => (snap?.volatility ?? null) as Record<string, unknown> | null, [snap]);
  const risk = useMemo(() => (snap?.risk ?? null) as Record<string, unknown> | null, [snap]);
  const forward = useMemo(() => (snap?.forwardQuote ?? null) as QuoteSide | null, [snap]);
  const warnings = useMemo(() => (snap?.warnings ?? []) as string[], [snap]);

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <h1 className="text-lg font-semibold text-accent">Execution Simulator</h1>
      <p className="text-xs text-steel">
        Simulation only — no transactions are signed or sent. Buy = spend USDC; Sell = spend the asset.
      </p>

      <Panel title="Simulation parameters">
        <div className="grid gap-4">
          <div className="grid gap-1">
            <label className="text-xs text-steel" htmlFor="asset">Asset</label>
            <select id="asset" className="input" value={assetId} onChange={(e) => setAssetId(e.target.value)} disabled={loading}>
              {SOLANA_TOKENS.map((t) => (
                <option key={t.coingeckoId} value={t.coingeckoId}>
                  {t.symbol} — {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-1">
            <span className="text-xs text-steel">Side</span>
            <div className="flex gap-2">
              {(["buy", "sell"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={loading}
                  onClick={() => setSide(s)}
                  className={cn("btn", side === s ? "btn-primary" : "btn-ghost", "uppercase")}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-1">
            <label className="text-xs text-steel" htmlFor="amount">Amount ({amountUnit})</label>
            <input id="amount" className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={side === "buy" ? "100" : "1.5"} disabled={loading} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-1">
              <label className="text-xs text-steel" htmlFor="slip">Slippage tolerance (%)</label>
              <input id="slip" className="input" inputMode="decimal" value={slippage} onChange={(e) => setSlippage(e.target.value)} disabled={loading} />
            </div>
            <div className="grid gap-1">
              <label className="text-xs text-steel" htmlFor="target">Target position (USD, optional)</label>
              <input id="target" className="input" inputMode="decimal" value={targetPositionUsd} onChange={(e) => setTargetPositionUsd(e.target.value)} placeholder="—" disabled={loading} />
            </div>
          </div>

          {clientError ? <p className="text-xs text-[var(--danger)]">{clientError}</p> : null}
          <button type="button" className="btn btn-primary justify-center" onClick={submit} disabled={loading || !amount}>
            {loading ? "Simulating…" : "Run simulation"}
          </button>
        </div>
      </Panel>

      {loading ? <StateMessage kind="loading" message="Fetching Jupiter quotes and price history…" /> : null}

      {!loading && result && !result.ok ? (
        <Panel title="Simulation error">
          <StateMessage
            kind="error"
            message={result.error ? `${result.error.code}: ${result.error.message}` : "The simulation was rejected."}
            hint={(result.errors ?? []).join(" · ")}
          />
        </Panel>
      ) : null}

      {!loading && result?.ok && snap ? (
        <div className="space-y-4">
          <Panel title="Quote summary">
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              <dt className="text-steel">Asset</dt>
              <dd className="font-mono-num">{result.asset?.symbol ?? "unknown"} <span className="text-steel text-xs">({result.asset?.mint})</span></dd>
              <dt className="text-steel">Expected output</dt>
              <dd className="font-mono-num">{fmtNum(expected.outputAmountUnits as number | null)} units</dd>
              <dt className="text-steel">Reference price</dt>
              <dd className="font-mono-num">{fmtUsd(expected.referencePriceUsd as number | null)}</dd>
              <dt className="text-steel">Execution price</dt>
              <dd className="font-mono-num">{fmtUsd(expected.executionPriceUsd as number | null)}</dd>
              <dt className="text-steel">Notional</dt>
              <dd className="font-mono-num">{fmtUsd(expected.notionalValueUsd as number | null)}</dd>
              <dt className="text-steel">Route hops</dt>
              <dd className="font-mono-num">{forward?.quote ? (forward.quote.routePlan as unknown[]).length : "—"}</dd>
            </dl>
            {forward?.provenance ? <ProvenanceRow {...forward.provenance} /> : null}
          </Panel>

          <Panel title="Price impact">
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              <dt className="text-steel">Provider (Jupiter)</dt>
              <dd className="font-mono-num">{fmtPct(impact?.providerPriceImpactPct as number | null, 6)}</dd>
              <dt className="text-steel">Computed |exec−ref|/ref</dt>
              <dd className="font-mono-num">{fmtPct(impact?.computedPriceImpactPct as number | null, 6)}</dd>
            </dl>
            <p className="mt-2 text-xs text-steel">Definitions are reported separately and never merged.</p>
            {(impact?.notes as string[] | undefined)?.length ? (
              <ul className="mt-1 list-disc pl-5 text-xs text-steel">
                {(impact?.notes as string[]).map((n, i) => <li key={i}>{n}</li>)}
              </ul>
            ) : null}
          </Panel>

          <Panel title="Fee breakdown">
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              {((cost?.components ?? []) as Array<{ label: string; value: number | null; source: string }>).map((c) => (
                <div key={c.label} className="col-span-2 grid grid-cols-2">
                  <dt className="text-steel">{c.label}</dt>
                  <dd className="font-mono-num">{fmtUsd(c.value)} <span className="text-xs text-steel">— {c.source}</span></dd>
                </div>
              ))}
              <dt className="text-steel">Total</dt>
              <dd className="font-mono-num">{fmtUsd(cost?.totalCostUsd as number | null)} ({fmtPct(cost?.totalCostPctOfNotional as number | null)})</dd>
            </dl>
          </Panel>

          <Panel title="Exit feasibility (reverse-side quote)">
            <p className="text-sm">
              Status: <span className="font-mono-num">{String(exitF?.status ?? "—")}</span> · round-trip cost {fmtPct(exitF?.roundTripCostPct as number | null)}
            </p>
            <ul className="mt-1 list-disc pl-5 text-xs text-steel">
              {((exitF?.reasons ?? []) as string[]).map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          </Panel>

          <Panel title="Volatility">
            {vol && vol.status === "ok" ? (
              <dl className="grid grid-cols-2 gap-y-2 text-sm">
                <dt className="text-steel">Annualized ({String(vol.interval)})</dt>
                <dd className="font-mono-num">{fmtPct(vol.annualizedVol as number | null)}</dd>
                <dt className="text-steel">Samples / N</dt>
                <dd className="font-mono-num">{String(vol.samples)} / {String(vol.annualizationN)}</dd>
                <dt className="text-steel">CALC_VERSION</dt>
                <dd className="font-mono-num">{String(vol.CALC_VERSION)}</dd>
              </dl>
            ) : (
              <StateMessage kind="empty" message={String(vol?.reason ?? "Volatility unavailable — no usable price history.")} />
            )}
          </Panel>

          <Panel title="Risk classification">
            <div className="flex items-center gap-3">
              <RiskStateBadge state={String(risk?.state ?? "INSUFFICIENT_DATA")} />
              <span className="text-xs text-steel font-mono-num">{String(risk?.CALC_VERSION ?? "")}</span>
            </div>
            <ul className="mt-2 list-disc pl-5 text-xs text-steel">
              {((risk?.reasons ?? []) as string[]).map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          </Panel>

          <Panel title="Warnings & provenance">
            {warnings.length === 0 ? <p className="text-xs text-steel">No warnings.</p> : (
              <ul className="list-disc pl-5 text-xs text-steel">
                {warnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            )}
            {((snap.provenance ?? []) as Array<{ source: string; endpoint: string; retrievedAt: string }>).map((p, i) => (
              <ProvenanceRow key={i} {...p} />
            ))}
            <p className="mt-2 text-xs text-steel">Snapshot taken at {String(snap.simulatedAt)} · {String(snap.CALC_VERSION)}</p>
          </Panel>
        </div>
      ) : null}
    </div>
  );
}
