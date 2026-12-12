"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LoadingState } from "@/components/shared/LoadingState";
import { ErrorState } from "@/components/shared/ErrorState";
import { EmptyState } from "@/components/shared/EmptyState";
import { ProvenanceBadge } from "@/components/shared/ProvenanceBadge";
import { apiGet, type ApiResult } from "@/lib/api-client";
import { formatCompact, formatPct, formatUsd, pctSign } from "@/lib/formatting";

type MarketCoin = {
  id: string;
  symbol: string;
  name: string;
  image: string;
  currentPrice: number | null;
  marketCap: number | null;
  marketCapRank: number | null;
  totalVolume: number | null;
  priceChange24hPct: number | null;
  sparkline7d: number[] | null;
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

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const w = 100;
  const h = 24;
  const path = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - ((v - min) / range) * h;
      return `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
  const up = values[values.length - 1] >= values[0];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden className="ml-2 inline-block">
      <path d={path} fill="none" stroke={up ? "var(--success)" : "var(--danger)"} strokeWidth="1.5" />
    </svg>
  );
}

export default function TerminalMarketPage() {
  const [result, setResult] = useState<ApiResult<MarketCoin[]> | null>(null);
  const [filter, setFilter] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    const r = await apiGet<MarketCoin[]>("/api/market/markets?per_page=100");
    setResult(r);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!result?.ok) return [];
    const q = filter.trim().toLowerCase();
    if (!q) return result.data;
    return result.data.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q),
    );
  }, [result, filter]);

  if (!result) return <LoadingState label="Loading markets" />;

  if (!result.ok) {
    return <ErrorState title="Markets unavailable" message={result.message} onRetry={load} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Markets</h1>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {result.provenance ? (
            <ProvenanceBadge
              source={result.provenance.source}
              timestamp={new Date(result.provenance.retrievedAt).toLocaleTimeString("en-US")}
              isStale={result.provenance.isStale}
            />
          ) : null}
          <input
            className="input w-full sm:w-56"
            placeholder="Filter by name or symbol…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Filter markets"
          />
          <button className="btn btn-ghost" onClick={load} disabled={refreshing}>
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>

      {filtered.length > 0 ? (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-steel">
                <th className="px-4 py-2 font-medium">Rank</th>
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 text-right font-medium">Price</th>
                <th className="px-4 py-2 text-right font-medium">24h %</th>
                <th className="px-4 py-2 text-right font-medium">Market Cap</th>
                <th className="px-4 py-2 text-right font-medium">24h Volume</th>
                <th className="px-4 py-2 font-medium">7d</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id} className="border-app border-t hover:opacity-90">
                  <td className="font-mono-num px-4 py-2.5 text-steel">
                    {c.marketCapRank ?? "—"}
                  </td>
                  <td className="px-4 py-2.5">
                    <Link href={`/terminal/assets/${c.id}`} className="flex items-center hover:text-accent">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={c.image} alt="" className="mr-2 h-5 w-5 rounded-full" />
                      <span className="font-medium">{c.name}</span>
                      <span className="ml-2 uppercase text-steel">{c.symbol}</span>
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
                  <td className="font-mono-num px-4 py-2.5 text-right">
                    {formatCompact(c.totalVolume)}
                  </td>
                  <td className="px-4 py-2.5">
                    {c.sparkline7d ? <Sparkline values={c.sparkline7d} /> : <span className="text-steel">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          title="No matching assets"
          description={`No assets match "${filter}". Clear the filter or refresh.`}
          action={
            <button
              className="btn btn-ghost"
              onClick={() => setFilter("")}
              disabled={filter === ""}
            >
              Clear filter
            </button>
          }
        />
      )}

      <p className="text-[11px] text-steel">
        Showing {filtered.length} of {result.data.length} assets (CoinGecko top-100 by market cap,
        page 1).
      </p>
    </div>
  );
}
