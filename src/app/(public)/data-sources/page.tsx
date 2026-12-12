import type { Metadata } from "next";
import Link from "next/link";
import { ProvenanceBadge } from "@/components/shared/ProvenanceBadge";

export const metadata: Metadata = {
  title: "Data Sources — ZYQTRA",
  description:
    "CoinGecko Pro API, Jupiter lite-api and Solana RPC: endpoints used by ZYQTRA and the provenance fields attached to every datum.",
};

const SECTION_LABEL = "font-mono-num text-[10px] uppercase tracking-[0.22em] text-steel";

const COINGECKO_ENDPOINTS = [
  ["/global", "Aggregate market context: total market capitalization, volume and dominance used for the ecosystem-level regime view."],
  ["/coins/markets", "Ranked market data — prices, market caps, volumes, 24h changes — for the Market module and Asset Scanner candidate list."],
  ["/search", "Asset resolution: mapping user-facing symbols and names to canonical CoinGecko asset IDs before any data is fetched."],
  ["/coins/{id}/market_chart", "Historical price series at the configured interval. This is the raw input for log returns and annualized volatility."],
];

const PROVENANCE_FIELDS = [
  ["source", "The provider that produced the datum: CoinGecko Pro, Jupiter lite-api, or Solana RPC."],
  ["endpoint", "The exact API path used, so an audit can replay the call (e.g. /coins/{id}/market_chart, /swap/v1/quote)."],
  ["timestamp", "ISO-8601 UTC moment the response was received by ZYQTRA — not the provider-side generation time, which may differ and is noted when available."],
  ["freshness", "Elapsed time since timestamp, evaluated against the configurable staleness window. Beyond the window, data is flagged STALE and excluded from classification."],
];

export default function DataSourcesPage() {
  return (
    <div className="mx-auto max-w-[900px] px-6 py-20 lg:px-8">
      <p className={SECTION_LABEL}>Data Sources</p>
      <h1 className="mt-5 text-3xl font-medium leading-tight tracking-tight text-ivory sm:text-4xl">
        Three providers. Every figure traceable.
      </h1>
      <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-steel">
        ZYQTRA consumes no proprietary or opaque feeds. Market history and context come from the
        CoinGecko Pro API, swap-route quotes from the Jupiter lite-api, and on-chain state from
        Solana RPC. Every datum rendered in the terminal carries a four-field provenance record.
      </p>

      {/* CoinGecko */}
      <section className="mt-16 py-10" style={{ borderTop: "1px solid var(--border)" }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-medium tracking-tight text-ivory">CoinGecko Pro API</h2>
          <ProvenanceBadge source="CoinGecko Pro" />
        </div>
        <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-steel">
          Primary market-data provider for prices, history and ecosystem context. Authenticated
          Pro-tier access with documented rate limits; responses are cached at the configured TTL and
          the cache age is included in freshness.
        </p>
        <div className="mt-6 divide-y" style={{ borderColor: "var(--border)" }}>
          {COINGECKO_ENDPOINTS.map(([ep, desc]) => (
            <div key={ep} className="grid gap-2 py-4 md:grid-cols-[240px_1fr] md:gap-6">
              <span className="font-mono-num text-[12.5px] text-accent">{ep}</span>
              <span className="text-[13px] leading-relaxed text-steel">{desc}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Jupiter */}
      <section className="py-10" style={{ borderTop: "1px solid var(--border)" }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-medium tracking-tight text-ivory">Jupiter lite-api</h2>
          <ProvenanceBadge source="Jupiter lite-api" />
        </div>
        <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-steel">
          Route-level swap quotes for the Solana ecosystem, used by the Trading Execution module for two
          distinct purposes: the forward quote that defines the simulated execution price, and the
          reverse quote that validates exit feasibility (see{" "}
          <Link href="/methodology" className="text-accent hover:opacity-80">
            Methodology §04
          </Link>
          ).
        </p>
        <div className="mt-6 divide-y" style={{ borderColor: "var(--border)" }}>
          {[
            ["/swap/v1/quote", "Quote for a given input/output mint and amount, returned with route details. The quoted out-amount feeds the price-impact and round-trip calculations. Indicative only — not a fill."],
          ].map(([ep, desc]) => (
            <div key={ep} className="grid gap-2 py-4 md:grid-cols-[240px_1fr] md:gap-6">
              <span className="font-mono-num text-[12.5px] text-accent">{ep}</span>
              <span className="text-[13px] leading-relaxed text-steel">{desc}</span>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[13px] leading-relaxed text-steel">
          The lite-api is the public, unauthenticated variant of Jupiter&apos;s quoting service —
          chosen deliberately so the terminal&apos;s quote provenance is reproducible without
          privileged access. Rate limits apply; failures surface as INSUFFICIENT DATA, never as a
          degraded classification.
        </p>
      </section>

      {/* Solana RPC */}
      <section className="py-10" style={{ borderTop: "1px solid var(--border)" }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-medium tracking-tight text-ivory">Solana RPC</h2>
          <ProvenanceBadge source="Solana RPC" />
        </div>
        <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-steel">
          Direct JSON-RPC access to Solana node state, used for the Exposure ledger — wallet-level
          SOL and SPL token balances, token account resolution, and transaction/finality
          confirmation. Balance figures are read at the slot reported in the response, and that slot
          timestamp becomes the provenance timestamp.
        </p>
        <div className="mt-6 divide-y" style={{ borderColor: "var(--border)" }}>
          {[
            ["getBalance", "Native SOL balance for the tracked wallet(s)."],
            ["getTokenAccountsByOwner", "SPL token accounts backing the exposure ledger."],
            ["getSlot / getBlockTime", "Slot-to-wallclock conversion for provenance timestamps."],
          ].map(([ep, desc]) => (
            <div key={ep} className="grid gap-2 py-4 md:grid-cols-[240px_1fr] md:gap-6">
              <span className="font-mono-num text-[12.5px] text-accent">{ep}</span>
              <span className="text-[13px] leading-relaxed text-steel">{desc}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Provenance fields */}
      <section className="py-10" style={{ borderTop: "1px solid var(--border)" }}>
        <h2 className="text-xl font-medium tracking-tight text-ivory">Provenance fields</h2>
        <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-steel">
          Every market datum in the terminal — every price, every σ, every quote — carries all four
          fields below. Where you see a figure in ZYQTRA, you will find a provenance badge nearby:
        </p>
        <div className="mt-4 inline-flex">
          <ProvenanceBadge source="CoinGecko Pro" timestamp="2026-12-12 08:42:10 UTC" />
          <span className="mx-3 text-steel">·</span>
          <ProvenanceBadge source="Jupiter lite-api" timestamp="2026-12-12 08:40:02 UTC" isStale />
        </div>
        <div className="mt-6 divide-y" style={{ borderColor: "var(--border)" }}>
          {PROVENANCE_FIELDS.map(([field, desc]) => (
            <div key={field} className="grid gap-2 py-4 md:grid-cols-[160px_1fr] md:gap-6">
              <span className="font-mono-num text-[12.5px] text-accent">{field}</span>
              <span className="text-[13px] leading-relaxed text-steel">{desc}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Staleness policy */}
      <section className="py-10" style={{ borderTop: "1px solid var(--border)" }}>
        <h2 className="text-xl font-medium tracking-tight text-ivory">Staleness policy</h2>
        <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-steel">
          Stale data is never silently consumed. If any required input exceeds its freshness window,
          the dependent analysis returns INSUFFICIENT DATA and the stale inputs are labeled
          accordingly. The staleness window is configurable per source in the terminal&apos;s
          Settings module.
        </p>
      </section>

      <div className="mt-16 flex flex-wrap gap-4 py-8" style={{ borderTop: "1px solid var(--border)" }}>
        <Link href="/terminal/overview" className="btn btn-primary">
          Explore Terminal
        </Link>
        <Link href="/methodology" className="btn btn-ghost">
          Methodology
        </Link>
      </div>
    </div>
  );
}
