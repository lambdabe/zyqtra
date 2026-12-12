"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LoadingState } from "@/components/shared/LoadingState";
import { ErrorState } from "@/components/shared/ErrorState";
import { EmptyState } from "@/components/shared/EmptyState";
import { ProvenanceBadge } from "@/components/shared/ProvenanceBadge";
import { apiGet, type ApiResult } from "@/lib/api-client";
import { formatCompact, formatPct, formatUsd, pctSign } from "@/lib/formatting";

type AssetRow = {
  id: string;
  name: string;
  symbol: string;
  currentPrice: number | null;
  priceChange24hPct: number | null;
  marketCap: number | null;
  marketCapRank: number | null;
};

type OverviewData = {
  global: {
    totalMarketCapUsd: number;
    totalVolumeUsd: number;
    marketCapChange24hPct: number;
    btcDominancePct: number;
    ethDominancePct: number;
    activeCryptocurrencies: number;
    markets: number;
  };
  topMarkets: AssetRow[];
  btc: AssetRow | null;
  eth: AssetRow | null;
};

type BreadthData = {
  universe: string;
  universeSize: number;
  up: number;
  down: number;
  flat: number;
  unknown: number;
  advancesSharePct: number | null;
  declinesSharePct: number | null;
  advanceDeclineRatio: number | null;
  medianChangePct: number | null;
};

function Pct({ value }: { value: number | null }) {
  const sign = pctSign(value);
  const color =
    sign === "+" ? "var(--success)" : sign === "-" ? "var(--danger)" : "var(--steel)";
  return (
    <span className="font-mono-num" style={{ color }}>
      {formatPct(value)}
    </span>
  );
}

export default function TerminalOverviewPage() {
  const [overview, setOverview] = useState<ApiResult<OverviewData> | null>(null);
  const [breadth, setBreadth] = useState<ApiResult<BreadthData> | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    const [o, b] = await Promise.all([
      apiGet<OverviewData>("/api/market/overview"),
      apiGet<BreadthData>("/api/market/breadth?limit=250"),
    ]);
    setOverview(o);
    setBreadth(b);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!overview || !breadth) {
    return <LoadingState label="Loading market overview" />;
  }

  if (!overview.ok) {
    return (
      <ErrorState title="Market data unavailable" message={overview.message} onRetry={load} />
    );
  }

  const g = overview.data.global;
  const prov = overview.provenance;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Market Overview</h1>
        <div className="flex items-center gap-3">
          {prov ? (
            <ProvenanceBadge
              source={prov?.source ?? "CoinGecko Pro"}
              timestamp={
                prov?.retrievedAt
                  ? new Date(prov.retrievedAt).toLocaleTimeString("en-US")
                  : undefined
              }
              isStale={prov?.isStale}
            />
          ) : null}
          <button className="btn btn-ghost" onClick={load} disabled={refreshing}>
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card p-4">
          <p className="text-[11px] uppercase tracking-wider text-steel">Total Market Cap</p>
          <p className="font-mono-num mt-1 text-xl">{formatCompact(g.totalMarketCapUsd)}</p>
          <p className="mt-1 text-xs">
            <Pct value={g.marketCapChange24hPct} /> <span className="text-steel">24h</span>
          </p>
        </div>
        <div className="card p-4">
          <p className="text-[11px] uppercase tracking-wider text-steel">24h Volume</p>
          <p className="font-mono-num mt-1 text-xl">{formatCompact(g.totalVolumeUsd)}</p>
        </div>
        <div className="card p-4">
          <p className="text-[11px] uppercase tracking-wider text-steel">BTC Dominance</p>
          <p className="font-mono-num mt-1 text-xl">
            {Number.isFinite(g.btcDominancePct) ? `${g.btcDominancePct.toFixed(2)}%` : "—"}
          </p>
        </div>
        <div className="card p-4">
          <p className="text-[11px] uppercase tracking-wider text-steel">ETH Dominance</p>
          <p className="font-mono-num mt-1 text-xl">
            {Number.isFinite(g.ethDominancePct) ? `${g.ethDominancePct.toFixed(2)}%` : "—"}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {[overview.data.btc, overview.data.eth].map((asset, i) =>
          asset ? (
            <Link
              key={asset.id}
              href={`/terminal/assets/${asset.id}`}
              className="card block p-4 transition-opacity hover:opacity-85"
            >
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium">{asset.name}</span>
                <span className="text-xs uppercase text-steel">{asset.symbol}</span>
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="font-mono-num text-lg">{formatUsd(asset.currentPrice)}</span>
                <Pct value={asset.priceChange24hPct} />
              </div>
              <p className="font-mono-num mt-2 text-xs text-steel">
                MCap {formatCompact(asset.marketCap)}
              </p>
            </Link>
          ) : (
            <div key={i} className="card p-4 text-[13px] text-steel">
              {i === 0 ? "BTC data unavailable" : "ETH data unavailable"}
            </div>
          ),
        )}
      </div>

      <div className="card p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Market Breadth — 24h</h2>
          <span className="font-mono-num text-xs text-steel">
            {breadth.ok ? `${breadth.data.up} up / ${breadth.data.down} down` : "unavailable"}
          </span>
        </div>
        {breadth.ok ? (
          <>
            <div
              className="mt-3 h-2 w-full overflow-hidden rounded-full"
              style={{ background: "var(--slate)" }}
            >
              <div
                className="h-full rounded-full"
                style={{
                  width: `${breadth.data.advancesSharePct ?? 0}%`,
                  background: "var(--success)",
                }}
              />
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
              <span className="font-mono-num" style={{ color: "var(--success)" }}>
                ↑ {breadth.data.up} ({breadth.data.advancesSharePct?.toFixed(1) ?? "—"}%)
              </span>
              <span className="font-mono-num text-center text-steel">→ {breadth.data.flat}</span>
              <span
                className="font-mono-num text-right"
                style={{ color: "var(--danger)" }}
              >
                ↓ {breadth.data.down} ({breadth.data.declinesSharePct?.toFixed(1) ?? "—"}%)
              </span>
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-steel">
              Universe: {breadth.data.universe}. Median 24h change:{" "}
              <span className="font-mono-num">{formatPct(breadth.data.medianChangePct)}</span>. A/D
              ratio:{" "}
              <span className="font-mono-num">
                {breadth.data.advanceDeclineRatio?.toFixed(2) ?? "—"}
              </span>
              . Figures are scoped to this universe only.
            </p>
          </>
        ) : (
          <p className="mt-2 text-[13px]" style={{ color: "var(--danger)" }}>
            Breadth data unavailable: {breadth.message}
          </p>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="border-app border-b px-4 py-3">
          <h2 className="text-sm font-semibold">Top 10 Assets</h2>
        </div>
        {overview.data.topMarkets.length > 0 ? (
          <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-steel">
                <th className="px-4 py-2 font-medium">#</th>
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 text-right font-medium">Price</th>
                <th className="px-4 py-2 text-right font-medium">24h</th>
                <th className="px-4 py-2 text-right font-medium">Market Cap</th>
              </tr>
            </thead>
            <tbody>
              {overview.data.topMarkets.map((c) => (
                <tr key={c.id} className="border-app border-t">
                  <td className="font-mono-num px-4 py-2.5 text-steel">
                    {c.marketCapRank ?? "—"}
                  </td>
                  <td className="px-4 py-2.5">
                    <Link href={`/terminal/assets/${c.id}`} className="hover:text-accent">
                      {c.name} <span className="uppercase text-steel">{c.symbol}</span>
                    </Link>
                  </td>
                  <td className="font-mono-num px-4 py-2.5 text-right">
                    {formatUsd(c.currentPrice)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Pct value={c.priceChange24hPct} />
                  </td>
                  <td className="font-mono-num px-4 py-2.5 text-right">
                    {formatCompact(c.marketCap)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        ) : (
          <EmptyState title="No market data" description="Top assets could not be loaded." />
        )}
      </div>
    </div>
  );
}
