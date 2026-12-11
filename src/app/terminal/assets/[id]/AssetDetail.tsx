"use client";

import { useCallback, useEffect, useState } from "react";
import { LoadingState } from "@/components/shared/LoadingState";
import { ErrorState } from "@/components/shared/ErrorState";
import { ProvenanceBadge } from "@/components/shared/ProvenanceBadge";
import PriceChart, { type PriceChartPoint } from "@/components/charts/PriceChart";
import { apiGet, type ApiResult } from "@/lib/api-client";
import { formatCompact, formatDateTime, formatPct, formatUsd, pctSign } from "@/lib/formatting";
import type { Provenance } from "@/lib/providers/coingecko";

type CoinDetail = {
  id: string;
  symbol: string;
  name: string;
  imageLarge: string | null;
  descriptionEn: string | null;
  currentPriceUsd: number | null;
  marketCapUsd: number | null;
  marketCapRank: number | null;
  totalVolumeUsd: number | null;
  priceChangePct: { h24: number | null; d7: number | null; d30: number | null };
  high24hUsd: number | null;
  low24hUsd: number | null;
  athUsd: number | null;
  athChangePct: number | null;
  atlUsd: number | null;
  circulatingSupply: number | null;
  totalSupply: number | null;
  lastUpdated: string | null;
};

type ChartSeries = { prices: { timestamp: number; price: number }[]; volumes: { timestamp: number; volume: number }[] };

type VolatilityData = {
  annualized: number;
  perInterval: number;
  returns: number;
  pointsUsed: number;
  pointsDropped: number;
  interval: string;
  annualizationFactor: number;
  periodReturnPct: number | null;
  windowDays: number;
};

type ProvenanceInfo = Pick<Provenance, "source" | "endpoint" | "retrievedAt" | "isStale">;

type DetailState = {
  detail: ApiResult<CoinDetail> | null;
  history: ApiResult<ChartSeries> | null;
  volatility: ApiResult<VolatilityData> | null;
  volatilityError: { message: string } | null;
};

const TABS = [
  "Overview",
  "Price History",
  "Volatility",
  "Market Activity",
  "Liquidity Context",
  "Data Provenance",
] as const;

const RANGES = [1, 7, 30, 90] as const;

function Pct({ value }: { value: number | null | undefined }) {
  const sign = pctSign(value);
  const color =
    sign === "+" ? "var(--success)" : sign === "-" ? "var(--danger)" : "var(--steel)";
  return (
    <span className="font-mono-num" style={{ color }}>
      {formatPct(value ?? null)}
    </span>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="card p-3">
      <p className="text-[10px] uppercase tracking-wider text-steel">{label}</p>
      <div className="font-mono-num mt-1 text-sm">{children}</div>
    </div>
  );
}

export function AssetDetail({ id }: { id: string }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const [detail, setDetail] = useState<ApiResult<CoinDetail> | null>(null);
  const [history, setHistory] = useState<ApiResult<ChartSeries> | null>(null);
  const [vol, setVol] = useState<ApiResult<VolatilityData> | null>(null);
  const [volError, setVolError] = useState<string | null>(null);
  const [provenances, setProvenances] = useState<{ detail: ProvenanceInfo | null; history: ProvenanceInfo | null; volatility: ProvenanceInfo | null }>({
    detail: null,
    history: null,
    volatility: null,
  });

  const loadDetail = useCallback(async () => {
    const r = await apiGet<CoinDetail>(`/api/assets/${encodeURIComponent(id)}`);
    setDetail(r);
    setProvenances((p) => ({ ...p, detail: r.ok ? r.provenance : null }));
  }, [id]);

  const loadHistory = useCallback(async () => {
    setHistory(null);
    const r = await apiGet<ChartSeries>(`/api/assets/${encodeURIComponent(id)}/history?days=${days}`);
    setHistory(r);
    setProvenances((p) => ({ ...p, history: r.ok ? r.provenance : null }));
  }, [id, days]);

  const loadVolatility = useCallback(async () => {
    setVol(null);
    setVolError(null);
    const r = await apiGet<VolatilityData>(`/api/assets/${encodeURIComponent(id)}/volatility?days=${days}`);
    setVol(r);
    setProvenances((p) => ({ ...p, volatility: r.ok ? r.provenance : null }));
    if (!r.ok) setVolError(r.message);
  }, [id, days]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);
  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);
  useEffect(() => {
    void loadVolatility();
  }, [loadVolatility]);

  if (!detail) return <LoadingState label="Loading asset" />;
  if (!detail.ok) {
    return <ErrorState title="Asset unavailable" message={detail.message} onRetry={loadDetail} />;
  }

  const d = detail.data;
  const liquidityRatio =
    d.totalVolumeUsd !== null && d.marketCapUsd !== null && d.marketCapUsd > 0
      ? (d.totalVolumeUsd / d.marketCapUsd) * 100
      : null;

  const first = history?.ok && history.data.prices.length > 0 ? history.data.prices[0] : null;
  const last =
    history?.ok && history.data.prices.length > 0
      ? history.data.prices[history.data.prices.length - 1]
      : null;
  const windowReturnPct =
    first && last && first.price > 0 ? ((last.price / first.price) - 1) * 100 : null;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {d.imageLarge ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={d.imageLarge} alt="" className="h-8 w-8 rounded-full" />
          ) : null}
          <div>
            <h1 className="text-lg font-semibold">
              {d.name} <span className="font-mono-num uppercase text-steel">{d.symbol}</span>
            </h1>
            <p className="font-mono-num text-xs text-steel">
              {d.marketCapRank ? `Rank #${d.marketCapRank}` : "unranked"} · Coingecko id:{" "}
              <span className="font-mono-num">{d.id}</span>
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="font-mono-num text-2xl">{formatUsd(d.currentPriceUsd)}</p>
          <Pct value={d.priceChangePct.h24} />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1" role="tablist">
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className="btn"
            style={{
              background: tab === t ? "var(--slate)" : "transparent",
              color: tab === t ? "var(--ivory)" : "var(--steel)",
              border: `1px solid ${tab === t ? "var(--champagne)" : "var(--border)"}`,
              fontWeight: tab === t ? 600 : 400,
            }}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Range selector shared by history + volatility tabs */}
      {(tab === "Price History" || tab === "Volatility") && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-steel">Range:</span>
          {RANGES.map((r) => (
            <button
              key={r}
              onClick={() => setDays(r)}
              className="btn btn-ghost font-mono-num"
              style={
                days === r
                  ? { borderColor: "var(--champagne)", color: "var(--champagne)" }
                  : undefined
              }
            >
              {r}d
            </button>
          ))}
          {history && (
            <span className="font-mono-num ml-3 text-xs text-steel">
              window return: {windowReturnPct === null ? "—" : formatPct(windowReturnPct)}
            </span>
          )}
        </div>
      )}

      {/* Overview */}
      {tab === "Overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Market Cap">{formatCompact(d.marketCapUsd)}</Stat>
            <Stat label="24h Volume">{formatCompact(d.totalVolumeUsd)}</Stat>
            <Stat label="24h High">{formatUsd(d.high24hUsd)}</Stat>
            <Stat label="24h Low">{formatUsd(d.low24hUsd)}</Stat>
            <Stat label="7d Change"><Pct value={d.priceChangePct.d7} /></Stat>
            <Stat label="30d Change"><Pct value={d.priceChangePct.d30} /></Stat>
            <Stat label="All-Time High">{formatUsd(d.athUsd)}</Stat>
            <Stat label="From ATH">
              <Pct value={d.athChangePct} />
            </Stat>
            <Stat label="Circulating Supply">{formatCompact(d.circulatingSupply, "")}</Stat>
            <Stat label="Total Supply">{d.totalSupply === null ? "—" : formatCompact(d.totalSupply, "")}</Stat>
            <Stat label="All-Time Low">{formatUsd(d.atlUsd)}</Stat>
            <Stat label="Last Updated">{d.lastUpdated ? formatDateTime(d.lastUpdated) : "—"}</Stat>
          </div>
          {d.descriptionEn && (
            <div className="card p-4">
              <h3 className="mb-2 text-sm font-semibold">About</h3>
              <p className="text-[13px] leading-relaxed text-steel">
                {d.descriptionEn.replace(/<[^>]*>/g, "").slice(0, 1200)}
                {d.descriptionEn.length > 1200 ? "…" : ""}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Price History */}
      {tab === "Price History" && (
        <div className="card p-4">
          {!history ? (
            <LoadingState label={`Loading ${days}-day price history`} />
          ) : !history.ok ? (
            <ErrorState title="Price history unavailable" message={history.message} onRetry={loadHistory} />
          ) : history.data.prices.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-steel">
              No price points returned for the {days}-day window.
            </p>
          ) : (
            <PriceChart points={history.data.prices as PriceChartPoint[]} />
          )}
        </div>
      )}

      {/* Volatility */}
      {tab === "Volatility" && (
        <div className="space-y-3">
          {!vol && !volError ? (
            <LoadingState label={`Computing ${days}-day volatility`} />
          ) : vol && vol.ok ? (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="Annualized Volatility">
                  {(vol.data.annualized * 100).toFixed(1)}%
                </Stat>
                <Stat label="Per-Interval Volatility">
                  {(vol.data.perInterval * 100).toFixed(3)}%
                </Stat>
                <Stat label="Log Returns Used">{vol.data.returns}</Stat>
                <Stat label="Bar Interval">
                  {vol.data.interval} (N={vol.data.annualizationFactor})
                </Stat>
                <Stat label="Window Return">
                  <Pct value={vol.data.periodReturnPct} />
                </Stat>
                <Stat label="Points Used">{vol.data.pointsUsed}</Stat>
                <Stat label="Points Dropped (invalid)">
                  {vol.data.pointsDropped}
                </Stat>
                <Stat label="Window">{vol.data.windowDays} days</Stat>
              </div>
              <p className="text-[11px] leading-relaxed text-steel">
                Methodology: log returns over validated positive prices (timestamps ordered
                ascending), σ = sample StdDev of returns, annualized as σ × √N where N is the
                number of {vol.data.interval} intervals per year. Deterministic — same input,
                same output. No figure is shown when the data is insufficient.
              </p>
            </>
          ) : (
            <ErrorState
              title="Volatility unavailable"
              message={volError ?? "Insufficient data."}
              onRetry={loadVolatility}
            />
          )}
        </div>
      )}

      {/* Market Activity */}
      {tab === "Market Activity" && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="24h Volume">{formatCompact(d.totalVolumeUsd)}</Stat>
          <Stat label="24h Change"><Pct value={d.priceChangePct.h24} /></Stat>
          <Stat label="7d Change"><Pct value={d.priceChangePct.d7} /></Stat>
          <Stat label="30d Change"><Pct value={d.priceChangePct.d30} /></Stat>
          <Stat label="24h High">{formatUsd(d.high24hUsd)}</Stat>
          <Stat label="24h Low">{formatUsd(d.low24hUsd)}</Stat>
          <Stat label="ATH">{formatUsd(d.athUsd)}</Stat>
          <Stat label="ATL">{formatUsd(d.atlUsd)}</Stat>
        </div>
      )}

      {/* Liquidity Context */}
      {tab === "Liquidity Context" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Market Cap">{formatCompact(d.marketCapUsd)}</Stat>
            <Stat label="24h Volume">{formatCompact(d.totalVolumeUsd)}</Stat>
            <Stat label="Volume / MCap">
              {liquidityRatio === null ? "—" : `${liquidityRatio.toFixed(2)}%`}
            </Stat>
            <Stat label="Circulating / Total Supply">
              {d.circulatingSupply !== null && d.totalSupply !== null && d.totalSupply > 0
                ? `${((d.circulatingSupply / d.totalSupply) * 100).toFixed(1)}%`
                : "—"}
            </Stat>
          </div>
          <p className="text-[11px] leading-relaxed text-steel">
            Liquidity context is derived from CoinGecko-reported aggregates only (24h volume
            relative to market capitalization, supply ratios). No order-book or on-chain
            liquidity data is incorporated; these ratios are indicative, not a measure of
            executable depth.
          </p>
        </div>
      )}

      {/* Data Provenance */}
      {tab === "Data Provenance" && (
        <div className="card divide-y divide-[var(--border)]">
          {[
            { label: "Asset detail", prov: provenances.detail },
            { label: "Price history / volatility input", prov: provenances.history },
            { label: "Volatility computation", prov: provenances.volatility },
          ].map(({ label, prov }) => (
            <div key={label} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div>
                <p className="text-sm font-medium">{label}</p>
                {prov ? (
                  <p className="font-mono-num mt-0.5 text-[11px] text-steel">
                    {prov.endpoint} · retrieved {formatDateTime(prov.retrievedAt)}
                  </p>
                ) : (
                  <p className="mt-0.5 text-[11px] text-steel">
                    Not yet loaded for this session/range.
                  </p>
                )}
              </div>
              {prov ? (
                <ProvenanceBadge
                  source={prov.source}
                  timestamp={new Date(prov.retrievedAt).toLocaleTimeString("en-US")}
                  isStale={prov.isStale}
                />
              ) : null}
            </div>
          ))}
          <div className="px-4 py-3 text-[11px] leading-relaxed text-steel">
            All market data is sourced from the CoinGecko Pro API and cached server-side
            (global/markets 60s, coin detail 120s, market charts 300s, search 600s). Numbers are
            never synthesized: when upstream data cannot be retrieved or validated, the terminal
            shows an explicit unavailable state. Volatility is computed deterministically by the
            in-repo quant engine.
          </div>
        </div>
      )}
    </div>
  );
}
