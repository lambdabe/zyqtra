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

      {!searching && !results && (
        <EmptyState
          title="Start typing to search"
          description="Search all CoinGecko-listed assets by name or ticker, then open a detail page for price history, volatility and market context."
        />
      )}
    </div>
  );
}
