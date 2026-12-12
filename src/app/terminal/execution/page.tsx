"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import COINGECKO from "@/config/coingecko.json";
import { Panel, RiskStateBadge, StateMessage, ProvenanceRow, fmtUsd, fmtPct, fmtNum } from "@/components/execution/panels";
import { SwapExecution, type SwapQuoteInfo } from "@/components/execution/swap-execution";
import { useDevnet } from "@/components/wallet/WalletProviders";
import { cn } from "@/lib/utils";

type Riser = {
  poolName: string;
  poolAddress: string;
  baseSymbol: string;
  priceUsd: number;
  change24hPct: number;
  liquidityUsd: number;
  volume24hUsd: number;
  transactions24h: number;
  volLiqRatio: number;
  risk: string;
};

type RisersResponse = {
  ok: boolean;
  data?: {
    poolsScreened: number;
    poolsPassing: number;
    poolsScreenedOut: number;
    risers: Riser[];
  };
  error?: { code: string; message: string };
};

type TokenLookup = {
  ok: boolean;
  data?: { mint: string; symbol: string; name: string; decimals: number; usdPrice: number | null; icon: string | null };
  error?: { status: number; reason: string };
};

const RISK_CLASS: Record<string, string> = {
  low: "status-low",
  moderate: "status-moderate",
  elevated: "status-high",
};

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
  const { devnet, setDevnet } = useDevnet();
  const [assetId, setAssetId] = useState(SOLANA_TOKENS[0]?.coingeckoId ?? "");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [amount, setAmount] = useState("");
  const [slippage, setSlippage] = useState("0.5");
  const [targetPositionUsd, setTargetPositionUsd] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SimResponse | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [risers, setRisers] = useState<RisersResponse | null>(null);
  const [mintInput, setMintInput] = useState("");
  const [resolving, setResolving] = useState(false);
  const [mintError, setMintError] = useState<string | null>(null);
  const [customToken, setCustomToken] = useState<TokenLookup["data"] | null>(null);

  const resolveMint = async () => {
    setMintError(null);
    setResolving(true);
    setCustomToken(null);
    try {
      const r = await fetch(`/api/market/token?mint=${encodeURIComponent(mintInput.trim())}`).then(
        (res) => res.json() as Promise<TokenLookup>,
      );
      if (r.ok && r.data) {
        setCustomToken(r.data);
        setAssetId("");
      } else {
        setMintError(
          r.error?.reason === "not_listed"
            ? "That mint is not listed on Jupiter — no route means no tradable check."
            : r.error?.reason === "invalid_mint"
              ? "Not a valid Solana mint address."
              : "Lookup failed — try again.",
        );
      }
    } finally {
      setResolving(false);
    }
  };

  useEffect(() => {
    let alive = true;
    void (async () => {
      const r = await fetch("/api/market/risers").then((res) => res.json() as Promise<RisersResponse>);
      if (alive) setRisers(r);
    })();
    return () => {
      alive = false;
    };
  }, []);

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
        ...(customToken ? { mint: customToken.mint } : { coingeckoId: assetId }),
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
  const routePlan = useMemo(
    () => ((forward?.quote?.routePlan ?? []) as Array<{ swapInfo?: { label?: string; inAmount?: string; outAmount?: string }; inputMint?: string; outputMint?: string; inAmount?: string; outAmount?: string }>),
    [forward],
  );

  const swapQuoteInfo = useMemo<SwapQuoteInfo | null>(() => {
    if (!forward?.quote || !result?.ok || !result.asset) return null;
    const q = forward.quote as SwapQuoteInfo["quote"];
    const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
    const assetDecimals = result.asset.decimals ?? null;
    const outputIsAsset = q.outputMint === result.asset.mint;
    const inputIsAsset = q.inputMint === result.asset.mint;
    return {
      quote: q,
      assetSymbol: result.asset.symbol,
      inputDecimals: inputIsAsset ? assetDecimals : q.inputMint === USDC ? 6 : q.inputMint === "So11111111111111111111111111111111111111112" ? 9 : null,
      outputDecimals: outputIsAsset ? assetDecimals : q.outputMint === USDC ? 6 : q.outputMint === "So11111111111111111111111111111111111111112" ? 9 : null,
    };
  }, [forward, result]);


  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <h1 className="text-lg font-semibold text-accent">Trading Execution</h1>
      <p className="text-xs text-steel">
        Simulation only — no transactions are signed or sent. Buy = spend USDC; Sell = spend the asset.
      </p>

      <Panel title="Rising with deep liquidity">
        <p className="text-xs text-steel">
          Solana pools up over the last 24h that also pass the liquidity screen — pool reserve ≥ $150k,
          turnover sanity, and real transaction flow. A screen for tradability, not a recommendation.
        </p>
        {risers === null ? (
          <p className="mt-3 text-xs text-steel">Screening pools…</p>
        ) : !risers.ok ? (
          <p className="mt-3 text-xs text-[var(--warning)]">
            Pool screen unavailable right now — {risers.error?.code ?? "unknown error"}.
          </p>
        ) : risers.data && risers.data.risers.length === 0 ? (
          <p className="mt-3 text-xs text-steel">
            {risers.data.poolsScreened} pools screened. None passed the liquidity screen — the risers today
            are thin pools. That is the honest result, not a bug.
          </p>
        ) : risers.data ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-[0.14em] text-steel">
                  <th className="pb-2 pr-3 font-medium">Token</th>
                  <th className="pb-2 pr-3 font-medium">Price</th>
                  <th className="pb-2 pr-3 font-medium">24h</th>
                  <th className="pb-2 pr-3 font-medium">Liquidity</th>
                  <th className="pb-2 pr-3 font-medium">24h volume</th>
                  <th className="pb-2 pr-3 font-medium">Risk</th>
                </tr>
              </thead>
              <tbody>
                {risers.data.risers.map((r) => (
                  <tr key={r.poolAddress ?? r.poolName} className="border-t border-[var(--border)]">
                    <td className="py-2 pr-3 font-medium">{r.baseSymbol}</td>
                    <td className="py-2 pr-3 font-mono-num">${r.priceUsd >= 1 ? r.priceUsd.toFixed(2) : r.priceUsd.toPrecision(4)}</td>
                    <td className="py-2 pr-3 font-mono-num" style={{ color: r.change24hPct > 0 ? "var(--success)" : undefined }}>
                      +{r.change24hPct.toFixed(1)}%
                    </td>
                    <td className="py-2 pr-3 font-mono-num">${fmtNum(r.liquidityUsd)}</td>
                    <td className="py-2 pr-3 font-mono-num">${fmtNum(r.volume24hUsd)}</td>
                    <td className="py-2 pr-3">
                      <span className={`tag ${RISK_CLASS[r.risk] ?? ""}`}>{r.risk}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[11px] text-steel">
              {risers.data.poolsPassing} of {risers.data.poolsScreened} top-volume pools passed. Every pool that
              failed the screen is a thin reserve, a wash-trade pattern, or a single-print pump.
            </p>
          </div>
        ) : null}
      </Panel>

      <Panel title="Network">
        <div className="flex items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={devnet}
            onClick={() => setDevnet(!devnet)}
            className={cn("btn", devnet ? "btn-primary" : "btn-ghost")}
          >
            {devnet ? "DEVNET" : "MAINNET"}
          </button>
          <span className="text-xs text-steel">
            {devnet
              ? "Devnet mode — connection uses api.devnet.solana.com. Note: devnet USDC/SOL liquidity is thin."
              : "Mainnet mode — swaps execute for real. Always review the confirmation panel."}
          </span>
        </div>
        {devnet ? (
          <p className="mt-2 text-xs text-[var(--warning)]">
            Jupiter devnet API (api.devnet.jup.ag) is not responding — devnet quoting and execution are disabled until it recovers.
          </p>
        ) : null}
      </Panel>

      <Panel title="Simulation parameters">
        <div className="grid gap-4">
          <div className="grid gap-1">
            <label className="text-xs text-steel" htmlFor="asset">
              {customToken ? "Asset (custom mint)" : "Asset"}
            </label>
            {customToken ? (
              <div className="flex items-center gap-2">
                <span className="tag" style={{ borderColor: "var(--champagne)" }}>
                  {customToken.symbol} — {customToken.name}
                </span>
                <span className="font-mono-num text-[11px] text-steel">
                  {customToken.usdPrice !== null ? `$${customToken.usdPrice.toPrecision(6)}` : "no live price"}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost ml-auto"
                  onClick={() => {
                    setCustomToken(null);
                    setMintInput("");
                    setAssetId(SOLANA_TOKENS[0]?.coingeckoId ?? "");
                  }}
                >
                  Use list
                </button>
              </div>
            ) : (
              <select id="asset" className="input" value={assetId} onChange={(e) => setAssetId(e.target.value)} disabled={loading}>
                {SOLANA_TOKENS.map((t) => (
                  <option key={t.coingeckoId} value={t.coingeckoId}>
                    {t.symbol} — {t.name}
                  </option>
                ))}
              </select>
            )}
            <div className="mt-2 flex gap-2">
              <input
                className="input flex-1"
                placeholder="…or paste any token contract (mint) address"
                value={mintInput}
                onChange={(e) => setMintInput(e.target.value)}
                aria-label="Token mint address"
                disabled={loading}
              />
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => void resolveMint()}
                disabled={resolving || mintInput.trim() === "" || loading}
              >
                {resolving ? "Resolving…" : "Check token"}
              </button>
            </div>
            {mintError ? <p className="text-xs text-[var(--danger)]">{mintError}</p> : null}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
              <dd className="font-mono-num min-w-0"><span className="break-all">{result.asset?.symbol ?? "unknown"}</span> <span className="text-steel text-xs break-all">({result.asset?.mint})</span></dd>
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

          <Panel title="Aggregated route">
            <p className="mb-2 text-xs text-steel">
              Jupiter aggregates Raydium, Orca, Meteora, Pump.fun AMM and others — legs below show each hop in route order.
            </p>
            {routePlan.length === 0 ? (
              <StateMessage kind="empty" message="No route data in the current quote." />
            ) : (
              <ol className="space-y-2">
                {routePlan.map((leg, i) => (
                  <li key={i} className="grid grid-cols-[24px_1fr] items-start gap-2 text-sm">
                    <span className="font-mono-num text-steel text-xs pt-1">{i + 1}.</span>
                    <div>
                      <span className="tag">{leg.swapInfo?.label ?? "unknown AMM"}</span>
                      <p className="font-mono-num text-xs text-steel mt-1 break-all">
                        in {leg.swapInfo?.inAmount ?? leg.inAmount ?? "—"} → out {leg.swapInfo?.outAmount ?? leg.outAmount ?? "—"}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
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

          <SwapExecution quoteInfo={swapQuoteInfo} />
        </div>
      ) : null}
    </div>
  );
}
