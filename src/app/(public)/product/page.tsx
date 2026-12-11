import type { Metadata } from "next";
import Link from "next/link";
import { TerminalPreview } from "@/components/landing/TerminalPreview";

export const metadata: Metadata = {
  title: "Product — ZYQTRA",
  description:
    "The ZYQTRA terminal: market context, asset scanning, execution simulation, exposure and reporting — one consistent risk vocabulary.",
};

const SECTION_LABEL = "font-mono-num text-[10px] uppercase tracking-[0.22em] text-steel";

const MODULES = [
  {
    name: "Overview",
    href: "/terminal/overview",
    body: "Session-level summary: feed status, market context headline, exposure snapshot and recent classifications. The entry point of the terminal.",
  },
  {
    name: "Market",
    href: "/terminal/market",
    body: "Market regime context for the Solana ecosystem: ranked assets from CoinGecko Pro, historical volatility from log returns annualized by interval, and price history with explicit provenance.",
  },
  {
    name: "Asset Scanner",
    href: "/terminal/assets",
    body: "Systematic screening across the asset universe. Each candidate carries source, endpoint, timestamp and freshness, plus a risk state from the four-state classifier.",
  },
  {
    name: "Execution Simulator",
    href: "/terminal/execution",
    body: "Pre-trade measurement: price impact as |Execution − Reference| / Reference × 100, and exit feasibility validated against a live reverse quote from Jupiter lite-api.",
  },
  {
    name: "Exposure",
    href: "/terminal/exposure",
    body: "Position-level ledger aggregated from Solana RPC balances, with the same risk vocabulary applied across holdings so exposure is comparable, not anecdotal.",
  },
  {
    name: "Reports",
    href: "/terminal/reports",
    body: "Audit-grade exports of any analysis: the figures, the formulas behind them, and the full provenance chain — source, endpoint, timestamp, freshness.",
  },
  {
    name: "Settings",
    href: "/terminal/settings",
    body: "Configurable risk thresholds for the classifier, sampling intervals, freshness windows and data-source preferences.",
  },
];

export default function ProductPage() {
  return (
    <>
      {/* Hero */}
      <section className="mx-auto max-w-[1200px] px-6 pb-16 pt-20 lg:px-8">
        <p className={SECTION_LABEL}>Product</p>
        <h1 className="mt-5 max-w-2xl text-3xl font-medium leading-tight tracking-tight text-ivory sm:text-4xl">
          One terminal. Seven modules. Zero hidden math.
        </h1>
        <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-steel">
          ZYQTRA is built as a workstation, not a widget wall. Every module reports in the same risk
          vocabulary and attaches the same provenance chain to every figure.
        </p>
      </section>

      {/* Preview */}
      <section className="mx-auto max-w-[1200px] px-6 pb-20 lg:px-8">
        <TerminalPreview />
      </section>

      {/* Modules */}
      <section className="mx-auto max-w-[1200px] px-6 pb-24 lg:px-8">
        <p className={SECTION_LABEL}>Modules</p>
        <div className="mt-8 divide-y" style={{ borderColor: "var(--border)" }}>
          {MODULES.map((m, i) => (
            <div
              key={m.name}
              className="grid gap-3 py-6 md:grid-cols-[48px_200px_1fr_auto] md:items-baseline md:gap-6"
              style={{ borderTop: i === 0 ? "1px solid var(--border)" : undefined }}
            >
              <span className="font-mono-num text-[11px] text-steel">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h2 className="text-[15px] font-medium text-ivory">{m.name}</h2>
              <p className="text-[13px] leading-relaxed text-steel">{m.body}</p>
              <Link
                href={m.href}
                className="font-mono-num whitespace-nowrap text-[11px] uppercase tracking-wider text-accent transition-opacity hover:opacity-80"
              >
                Open →
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Design principles */}
      <section className="px-6 py-24" style={{ background: "var(--graphite)" }}>
        <div className="mx-auto max-w-[1200px] lg:px-8">
          <p className={SECTION_LABEL}>Design Principles</p>
          <div className="mt-8 grid gap-8 md:grid-cols-3">
            {[
              [
                "Measurement over prediction",
                "The terminal computes descriptive statistics and pre-trade impact. It does not forecast prices, and it does not pretend to.",
              ],
              [
                "Provenance by default",
                "Source, endpoint, timestamp and freshness travel with every datum. Stale data is labeled stale — never silently refreshed or silently aged.",
              ],
              [
                "Explicit uncertainty",
                "INSUFFICIENT DATA is a first-class risk state. When the inputs cannot support a classification, the terminal says so rather than guessing.",
              ],
            ].map(([title, body]) => (
              <div key={title}>
                <h3 className="text-[14px] font-medium text-ivory">{title}</h3>
                <p className="mt-2.5 text-[13px] leading-relaxed text-steel">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-[1200px] px-6 py-20 text-center lg:px-8">
        <h2 className="mx-auto max-w-xl text-2xl font-medium tracking-tight text-ivory sm:text-3xl">
          See the terminal for yourself.
        </h2>
        <div className="mt-8 flex justify-center">
          <Link href="/terminal/overview" className="btn btn-primary">
            Explore Terminal
          </Link>
        </div>
      </section>
    </>
  );
}
