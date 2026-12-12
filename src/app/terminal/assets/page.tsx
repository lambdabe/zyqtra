"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LoadingState } from "@/components/shared/LoadingState";
import { ErrorState } from "@/components/shared/ErrorState";
import { EmptyState } from "@/components/shared/EmptyState";
import { ProvenanceBadge } from "@/components/shared/ProvenanceBadge";
import { apiGet, type ApiResult, type ApiProvenance } from "@/lib/api-client";

type SearchResult = {
  id: string;
  name: string;
  symbol: string;
  marketCapRank: number | null;
  thumb: string | null;
};

type TopCoin = {
  id: string;
  name: string;
  symbol: string;
  image: string | null;
  marketCapRank: number | null;
};

export default function TerminalAssetsSearchPage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ApiResult<SearchResult[]> | null>(null);
  const [searching, setSearching] = useState(false);
  const [prov, setProv] = useState<ApiProvenance>(null);
  const [lastQuery, setLastQuery] = useState("");

  const runSearch = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (trimmed === "") return;
    setSearching(true);
    setLastQuery(trimmed);
    const r = await apiGet<SearchResult[]>(`/api/assets/search?q=${encodeURIComponent(trimmed)}`);
    setResults(r);
    setProv(r.ok ? r.provenance : null);
    setSearching(false);
  }, []);

  const emptyResults = results?.ok && results.data.length === 0;

  // Default view: top market-rank assets so the page lands with something real, not an empty box.
  const [topCoins, setTopCoins] = useState<TopCoin[] | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const r = await apiGet<TopCoin[]>("/api/market/markets?per_page=30");
      if (alive && r.ok) setTopCoins(r.data);
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Asset Search</h1>
        {prov ? (
          <ProvenanceBadge
            source={prov.source}
            timestamp={new Date(prov.retrievedAt).toLocaleTimeString("en-US")}
            isStale={prov.isStale}
          />
        ) : null}
      </div>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch(query);
        }}
      >
        <input
          className="input flex-1"
          placeholder="Search assets by name or symbol (e.g. bitcoin, SOL)…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Asset search query"
        />
        <button className="btn btn-primary" type="submit" disabled={searching || query.trim() === ""}>
          {searching ? "Searching…" : "Search"}
        </button>
      </form>

      {searching && <LoadingState label="Searching assets" />}

      {!searching && results && !results.ok && (
        <ErrorState
          title="Search unavailable"
          message={results.message}
          onRetry={() => void runSearch(lastQuery)}
        />
      )}

      {!searching && results?.ok && results.data.length > 0 && (
        <div className="card divide-y divide-[var(--border)] overflow-hidden">
          {results.data.map((r) => (
            <Link
              key={r.id}
              href={`/terminal/assets/${r.id}`}
              className="flex items-center gap-3 px-4 py-3 text-sm transition-opacity hover:opacity-80"
            >
              {r.thumb ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.thumb} alt="" className="h-6 w-6 rounded-full" />
              ) : (
                <span
                  className="h-6 w-6 rounded-full"
                  style={{ background: "var(--slate)" }}
                  aria-hidden
                />
              )}
              <span className="font-medium">{r.name}</span>
              <span className="font-mono-num uppercase text-steel">{r.symbol}</span>
              <span className="font-mono-num ml-auto text-xs text-steel">
                {r.marketCapRank ? `Rank #${r.marketCapRank}` : "unranked"}
              </span>
            </Link>
          ))}
        </div>
      )}

      {!searching && emptyResults && (
        <EmptyState
          title="No assets found"
          description={`No CoinGecko assets match "${lastQuery}". Try another name or symbol.`}
        />
      )}

      {!searching && !results && topCoins && topCoins.length > 0 && (
        <div>
          <p className="font-mono-num text-[10px] uppercase tracking-[0.22em] text-steel">
            Browse by market rank
          </p>
          <div className="card mt-3 grid grid-cols-1 overflow-hidden md:grid-cols-2 md:divide-x divide-y divide-[var(--border)]">
            {topCoins.map((c) => (
              <Link
                key={c.id}
                href={`/terminal/assets/${c.id}`}
                className="flex items-center gap-3 px-4 py-3 text-sm transition-opacity hover:opacity-80"
              >
                {c.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.image} alt="" className="h-6 w-6 rounded-full" />
                ) : (
                  <span className="h-6 w-6 rounded-full" style={{ background: "var(--slate)" }} aria-hidden />
                )}
                <span className="font-medium">{c.name}</span>
                <span className="font-mono-num uppercase text-steel">{c.symbol}</span>
                <span className="font-mono-num ml-auto text-xs text-steel">
                  {c.marketCapRank ? `Rank #${c.marketCapRank}` : "unranked"}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {!searching && !results && !topCoins && (
        <EmptyState
          title="Loading market list"
          description="Top CoinGecko assets load here; search narrows it to any listed name or ticker."
        />
      )}
    </div>
  );
}
