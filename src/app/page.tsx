import Link from "next/link";
import { SiteHeader } from "@/components/landing/SiteHeader";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { TerminalPreview } from "@/components/landing/TerminalPreview";
import { CapabilitiesGrid } from "@/components/landing/CapabilitiesGrid";

const SECTION_LABEL = "font-mono-num text-[10px] uppercase tracking-[0.22em] text-steel";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="flex-1">
        {/* ── Hero ─────────────────────────────────────────────── */}
        <section className="mx-auto max-w-[1200px] px-6 pb-20 pt-24 lg:px-8 lg:pt-32">
          <p className={SECTION_LABEL}>Market Risk Intelligence</p>
          <h1 className="mt-6 max-w-3xl text-4xl font-medium leading-[1.15] tracking-tight text-ivory sm:text-5xl lg:text-[56px]">
            Risk you can check.{" "}
            <span className="text-accent">Not vibes you must trust.</span>
          </h1>
          <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-steel">
            ZYQTRA is a market risk terminal for Solana digital assets. It measures what can be
            measured — volatility from returns, impact from prices, feasibility from live quotes —
            and declines to predict what cannot.
          </p>
          <div className="mt-10 flex flex-wrap items-center gap-4">
            <Link href="/terminal/overview" className="btn btn-primary">
              Explore Terminal
            </Link>
            <Link href="/methodology" className="btn btn-ghost">
              Explore Methodology
            </Link>
          </div>
        </section>

        {/* ── Product terminal preview ─────────────────────────── */}
        <section className="mx-auto max-w-[1200px] px-6 pb-24 lg:px-8">
          <TerminalPreview />
        </section>

        {/* ── Problem statement ────────────────────────────────── */}
        <section className="px-6 py-24" style={{ background: "var(--graphite)" }}>
          <div className="mx-auto grid max-w-[1200px] gap-12 lg:grid-cols-[1fr_1.4fr] lg:px-8">
            <div>
              <p className={SECTION_LABEL}>The Problem</p>
              <h2 className="mt-5 text-2xl font-medium leading-snug tracking-tight text-ivory sm:text-3xl">
                Most risk tooling shows you a dashboard. Very little of it shows you how the numbers
                were made.
              </h2>
            </div>
            <div className="flex flex-col gap-6">
              {[
                [
                  "Unstated math",
                  "A “volatility” figure without its interval, return convention, or annualization method is not a measurement — it is a mood. Two vendors can report the same asset and disagree by a factor of three, and neither is wrong.",
                ],
                [
                  "Impact treated as noise",
                  "Execution costs on thin order books are the difference between a plan and a hope. Slippage is rarely simulated against a live reverse quote before the trade.",
                ],
                [
                  "Silent staleness",
                  "Dashboards render the last successful fetch without saying when it happened. Data that is 40 minutes old looks identical to data that is 40 seconds old.",
                ],
              ].map(([title, body]) => (
                <div
                  key={title}
                  className="card px-6 py-5"
                  style={{ background: "var(--obsidian)" }}
                >
                  <h3 className="text-[14px] font-medium text-ivory">{title}</h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-steel">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Capabilities ─────────────────────────────────────── */}
        <section className="mx-auto max-w-[1200px] px-6 py-24 lg:px-8">
          <p className={SECTION_LABEL}>Core Capabilities</p>
          <h2 className="mt-5 max-w-xl text-2xl font-medium tracking-tight text-ivory sm:text-3xl">
            Six modules, one consistent risk vocabulary.
          </h2>
          <div className="mt-12 -mx-6 lg:-mx-8">
            <CapabilitiesGrid />
          </div>
        </section>

        {/* ── Methodology / transparency ───────────────────────── */}
        <section className="px-6 py-24" style={{ background: "var(--graphite)" }}>
          <div className="mx-auto max-w-[1200px] lg:px-8">
            <div className="grid gap-12 lg:grid-cols-[1fr_1.4fr]">
              <div>
                <p className={SECTION_LABEL}>Methodology & Transparency</p>
                <h2 className="mt-5 text-2xl font-medium leading-snug tracking-tight text-ivory sm:text-3xl">
                  Every figure is a formula plus a provenance chain.
                </h2>
                <p className="mt-4 text-[14px] leading-relaxed text-steel">
                  ZYQTRA makes no prediction claims. The terminal states what happened, how it was
                  computed, and how fresh it is — nothing more.
                </p>
                <Link
                  href="/methodology"
                  className="font-mono-num mt-8 inline-block text-[12px] uppercase tracking-wider text-accent transition-opacity hover:opacity-80"
                >
                  Read the full methodology →
                </Link>
              </div>
              <dl className="grid gap-px sm:grid-cols-2" style={{ background: "var(--border)" }}>
                {[
                  ["Returns", "Log returns r_t = ln(P_t / P_{t−1}) — additive across time, symmetric."],
                  ["Volatility", "σ = StdDev(r_t) × √N, annualized by the sampling interval actually used."],
                  ["Price impact", "|Execution − Reference| / Reference × 100, against a stated reference price."],
                  ["Exit feasibility", "Validated with a live reverse quote before any state is assigned."],
                  ["Risk states", "LOW / MODERATE / HIGH / INSUFFICIENT DATA, thresholds configurable."],
                  ["Provenance", "source · endpoint · timestamp · freshness, attached to every datum."],
                ].map(([term, def]) => (
                  <div key={term} className="px-5 py-5" style={{ background: "var(--graphite)" }}>
                    <dt className="font-mono-num text-[11px] uppercase tracking-wider text-accent">
                      {term}
                    </dt>
                    <dd className="mt-2 text-[12.5px] leading-relaxed text-steel">{def}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        {/* ── Data integration ────────────────────────────────── */}
        <section className="mx-auto max-w-[1200px] px-6 py-24 lg:px-8">
          <p className={SECTION_LABEL}>Data Integration</p>
          <div className="mt-8 grid gap-px md:grid-cols-3" style={{ background: "var(--border)" }}>
            {[
              [
                "CoinGecko Pro",
                "Global market context, ranked market data, asset search and historical market_chart series. Primary source for prices and OHLC-adjacent history.",
              ],
              [
                "Jupiter lite-api",
                "Route-level swap quotes from /swap/v1/quote, used for execution simulation and reverse-quote exit feasibility on Solana.",
              ],
              [
                "Solana RPC",
                "Direct on-chain state: balances, token accounts and finality confirmation for the exposure ledger.",
              ],
            ].map(([name, body]) => (
              <div key={name} className="px-6 py-7" style={{ background: "var(--obsidian)" }}>
                <p className="font-mono-num text-[12px] tracking-wider text-ivory">{name}</p>
                <p className="mt-3 text-[13px] leading-relaxed text-steel">{body}</p>
              </div>
            ))}
          </div>
          <Link
            href="/data-sources"
            className="font-mono-num mt-8 inline-block text-[12px] uppercase tracking-wider text-accent transition-opacity hover:opacity-80"
          >
            Full data-source documentation →
          </Link>
        </section>

        {/* ── CTA ──────────────────────────────────────────────── */}
        <section className="px-6 py-24" style={{ borderTop: "1px solid var(--border)" }}>
          <div className="mx-auto max-w-[1200px] text-center lg:px-8">
            <h2 className="mx-auto max-w-2xl text-2xl font-medium leading-snug tracking-tight text-ivory sm:text-3xl">
              Open the terminal and see the math behind every number.
            </h2>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <Link href="/terminal/overview" className="btn btn-primary">
                Explore Terminal
              </Link>
              <Link href="/methodology" className="btn btn-ghost">
                Explore Methodology
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
