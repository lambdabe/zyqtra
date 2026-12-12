"use client";

import { useMemo, useState } from "react";
import { Panel, StateMessage, fmtUsd, fmtPct, fmtNum } from "@/components/execution/panels";

interface Holding {
  mint: string;
  symbol: string | null;
  name: string | null;
  amount: number | null;
  decimals: number;
  priceUsd: number | null;
  valueUsd: number | null;
  concentrationPct: number | null;
  priceStatus: string;
}

interface PortfolioResponse {
  ok: boolean;
  status?: string;
  reason?: string;
  errors?: string[];
  solBalance?: { lamports: number; sol: number; priceUsd: number | null; valueUsd: number | null } | null;
  solConcentrationPct?: number | null;
  holdings?: Holding[];
  unpricedTokens?: Array<{ mint: string; amount: number | null; symbol: string | null; note: string }>;
  totalValueUsd?: number | null;
  largestHoldingPct?: number | null;
  dataSources?: Array<{ source: string; endpoint: string; note: string }>;
  warnings?: string[];
}

function shortMint(mint: string): string {
  return mint.length > 10 ? `${mint.slice(0, 4)}…${mint.slice(-4)}` : mint;
}

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border border-app bg-card/60 p-3">
      <p className="text-[11px] uppercase tracking-wide text-steel">{label}</p>
      <p className="mt-1 font-mono-num text-lg font-semibold text-accent">{value}</p>
      {sub ? <p className="text-[11px] text-steel">{sub}</p> : null}
    </div>
  );
}

export default function ExposurePage() {
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<PortfolioResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [hideDust, setHideDust] = useState(true);

  const submit = async () => {
    setError(null);
    setData(null);
    setShowAll(false);
    const trimmed = address.trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(trimmed)) {
      setError("Enter a valid base58 Solana address (32–44 characters).");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/wallet/${encodeURIComponent(trimmed)}/portfolio`);
      const json = (await res.json()) as PortfolioResponse;
      if (!res.ok || json.ok === false) {
        setError(json.errors?.join(" · ") ?? `Request failed (HTTP ${res.status}).`);
      } else {
        setData(json);
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  const visibleHoldings = useMemo(() => {
    const all = data?.holdings ?? [];
    return hideDust ? all.filter((h) => (h.valueUsd ?? 0) >= 1) : all;
  }, [data, hideDust]);
  const hiddenCount = (data?.holdings?.length ?? 0) - visibleHoldings.length;
  const shown = showAll ? visibleHoldings : visibleHoldings.slice(0, 15);
  const pricedCount = (data?.holdings ?? []).filter((h) => h.priceStatus === "priced").length;

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <h1 className="text-lg font-semibold text-accent">Wallet Exposure</h1>
      <p className="text-xs text-steel">
        Read-only address lookup — every SPL Token &amp; Token-2022 account, priced where a market price exists. No wallet
        connection, no signing, no seed phrase — this app never asks for one.
      </p>

      <Panel title="Address">
        <div className="flex gap-2">
          <input
            className="input flex-1"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            placeholder="Solana public key (base58)"
            disabled={loading}
            aria-label="Wallet address"
          />
          <button type="button" className="btn btn-primary" onClick={submit} disabled={loading || !address.trim()}>
            {loading ? "Loading…" : "Fetch"}
          </button>
        </div>
        {error ? <p className="mt-2 text-xs text-[var(--danger)]">{error}</p> : null}
      </Panel>

      {loading ? <StateMessage kind="loading" message="Querying Solana RPC for balances…" /> : null}

      {!loading && data?.status === "insufficient_data" ? (
        <Panel title="Data unavailable">
          <StateMessage kind="empty" message={data.reason ?? "RPC did not return usable data."} hint="The public Solana RPC is rate-limited; try again shortly." />
        </Panel>
      ) : null}

      {!loading && data?.ok ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard
              label="Total value"
              value={fmtUsd(data.totalValueUsd ?? null)}
              sub="priced assets only"
            />
            <StatCard
              label="SOL balance"
              value={fmtNum(data.solBalance?.sol ?? null)}
              sub={fmtUsd(data.solBalance?.valueUsd ?? null)}
            />
            <StatCard
              label="Tokens found"
              value={String(data.holdings?.length ?? 0)}
              sub={`${pricedCount} with market price`}
            />
            <StatCard
              label="Largest holding"
              value={fmtPct(data.largestHoldingPct ?? null)}
              sub={`SOL ${fmtPct(data.solConcentrationPct ?? null)}`}
            />
          </div>

          <Panel
            title={`Holdings (${visibleHoldings.length}${hiddenCount > 0 ? ` shown · ${hiddenCount} dust hidden` : ""})`}
            actions={
              data.holdings && data.holdings.length > 15 ? (
                <div className="flex items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-steel">
                    <input type="checkbox" checked={hideDust} onChange={(e) => setHideDust(e.target.checked)} className="accent-[var(--accent)]" />
                    hide dust &lt; $1
                  </label>
                  <button type="button" className="btn btn-ghost text-xs" onClick={() => setShowAll((s) => !s)}>
                    {showAll ? "Show top 15" : `Show all ${visibleHoldings.length}`}
                  </button>
                </div>
              ) : null
            }
          >
            {shown.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-steel border-b border-app">
                      <th className="py-1.5 pr-2">Token</th>
                      <th className="py-1.5 pr-2 text-right">Amount</th>
                      <th className="py-1.5 pr-2 text-right">Price</th>
                      <th className="py-1.5 pr-2 text-right">Value</th>
                      <th className="py-1.5 pr-2 text-right">Weight</th>
                      <th className="py-1.5">Share</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono-num">
                    {shown.map((h) => (
                      <tr key={h.mint} className="border-b border-app/50 hover:bg-card/40">
                        <td className="py-1.5 pr-2">
                          <div className="flex flex-col">
                            <span className="font-medium">{h.symbol ?? h.name ?? <span className="text-steel">unknown</span>}</span>
                            {h.symbol ? <span className="text-[11px] text-steel">{h.name}</span> : null}
                            <a
                              href={`https://solscan.io/token/${h.mint}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-steel underline decoration-dotted hover:text-accent"
                              title={h.mint}
                            >
                              {shortMint(h.mint)}
                            </a>
                          </div>
                        </td>
                        <td className="py-1.5 pr-2 text-right">{fmtNum(h.amount)}</td>
                        <td className="py-1.5 pr-2 text-right">{fmtUsd(h.priceUsd)}</td>
                        <td className="py-1.5 pr-2 text-right">
                          {h.priceStatus === "priced" ? (
                            fmtUsd(h.valueUsd)
                          ) : (
                            <span className="text-xs uppercase text-[var(--warning)]" title="No market price — excluded from totals, not estimated">no price</span>
                          )}
                        </td>
                        <td className="py-1.5 pr-2 text-right">{fmtPct(h.concentrationPct)}</td>
                        <td className="py-1.5">
                          {h.concentrationPct !== null ? (
                            <div className="h-1.5 w-24 rounded bg-app/60" role="presentation">
                              <div
                                className="h-1.5 rounded bg-[var(--accent)]"
                                style={{ width: `${Math.min(100, (h.concentrationPct ?? 0) * 100)}%` }}
                              />
                            </div>
                          ) : (
                            <span className="text-xs text-steel">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <StateMessage kind="empty" message="No SPL token accounts found for this address." />
            )}
          </Panel>

          {data.unpricedTokens?.length && !hideDust ? (
            <Panel title={`Unpriced tokens (${data.unpricedTokens.length})`}>
              <p className="mb-2 text-xs text-steel">
                No market price available — values are not estimated or fabricated, so these are excluded from totals.
              </p>
              <ul className="list-disc pl-5 text-xs text-steel">
                {data.unpricedTokens.map((t) => (
                  <li key={t.mint} className="font-mono-num">
                    {t.symbol ?? "unknown"} <span className="text-steel break-all">({t.mint})</span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          <Panel title="Data sources & warnings">
            <ul className="list-disc pl-5 text-xs text-steel">
              {(data.warnings ?? []).map((w, i) => <li key={i}>{w}</li>)}
              {(data.dataSources ?? []).map((d, i) => (
                <li key={`src-${i}`}>
                  <span className="text-foreground/80">{d.source}</span> — <span className="font-mono-num">{d.endpoint}</span> ({d.note})
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      ) : null}
    </div>
  );
}
