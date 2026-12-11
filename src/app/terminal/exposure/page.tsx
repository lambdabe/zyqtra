"use client";

import { useState } from "react";
import { Panel, StateMessage, fmtUsd, fmtPct, fmtNum } from "@/components/execution/panels";

interface PortfolioResponse {
  ok: boolean;
  status?: string;
  reason?: string;
  errors?: string[];
  solBalance?: { lamports: number; sol: number; priceUsd: number | null; valueUsd: number | null } | null;
  solConcentrationPct?: number | null;
  holdings?: Array<{
    mint: string;
    symbol: string | null;
    amount: number | null;
    decimals: number;
    priceUsd: number | null;
    valueUsd: number | null;
    concentrationPct: number | null;
    priceStatus: string;
  }>;
  unpricedTokens?: Array<{ mint: string; amount: number | null; symbol: string | null; note: string }>;
  totalValueUsd?: number | null;
  largestHoldingPct?: number | null;
  warnings?: string[];
}

export default function ExposurePage() {
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<PortfolioResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    setData(null);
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

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <h1 className="text-lg font-semibold text-accent">Wallet Exposure</h1>
      <p className="text-xs text-steel">
        Read-only address lookup via public RPC. No wallet connection, no signing, no seed phrase — this app never asks for one.
      </p>

      <Panel title="Address">
        <div className="flex gap-2">
          <input
            className="input flex-1"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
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
          <Panel title="Summary">
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              <dt className="text-steel">Total value (priced assets)</dt>
              <dd className="font-mono-num">{fmtUsd(data.totalValueUsd ?? null)}</dd>
              <dt className="text-steel">SOL balance</dt>
              <dd className="font-mono-num">{fmtNum(data.solBalance?.sol ?? null)} ({fmtUsd(data.solBalance?.valueUsd ?? null)})</dd>
              <dt className="text-steel">SOL concentration</dt>
              <dd className="font-mono-num">{fmtPct(data.solConcentrationPct ?? null)}</dd>
              <dt className="text-steel">Largest holding</dt>
              <dd className="font-mono-num">{fmtPct(data.largestHoldingPct ?? null)}</dd>
            </dl>
          </Panel>

          <Panel title={`Holdings (${data.holdings?.length ?? 0})`}>
            {data.holdings?.length ? (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-steel border-b border-app">
                    <th className="py-1 pr-2">Token</th>
                    <th className="py-1 pr-2">Amount</th>
                    <th className="py-1 pr-2">Value</th>
                    <th className="py-1">Concentration</th>
                  </tr>
                </thead>
                <tbody className="font-mono-num">
                  {data.holdings.map((h) => (
                    <tr key={h.mint} className="border-b border-app/50">
                      <td className="py-1.5 pr-2">{h.symbol ?? <span className="text-steel">unknown</span>}</td>
                      <td className="py-1.5 pr-2">{fmtNum(h.amount)}</td>
                      <td className="py-1.5 pr-2">{h.priceStatus === "priced" ? fmtUsd(h.valueUsd) : <span className="text-xs uppercase text-[var(--warning)]">unsupported — no price</span>}</td>
                      <td className="py-1.5">{fmtPct(h.concentrationPct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <StateMessage kind="empty" message="No SPL token accounts found for this address." />
            )}
          </Panel>

          {data.unpricedTokens?.length ? (
            <Panel title="Unsupported / unpriced tokens">
              <ul className="list-disc pl-5 text-xs text-steel">
                {data.unpricedTokens.map((t) => (
                  <li key={t.mint} className="font-mono-num">
                    {t.symbol ?? "unknown"} <span className="text-steel">({t.mint})</span> — {t.note}
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          <Panel title="Data sources & warnings">
            <ul className="list-disc pl-5 text-xs text-steel">
              {(data.warnings ?? []).map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          </Panel>
        </div>
      ) : null}
    </div>
  );
}
