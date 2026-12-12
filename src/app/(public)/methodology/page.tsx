import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Methodology — ZYQTRA",
  description:
    "How ZYQTRA computes returns, volatility, price impact, exit feasibility and risk classification — with every formula stated.",
};

const SECTION_LABEL = "font-mono-num text-[10px] uppercase tracking-[0.22em] text-steel";

function Formula({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="font-mono-num my-4 rounded-md px-4 py-3 text-[13px] text-ivory"
      style={{ background: "var(--obsidian)", border: "1px solid var(--border)" }}
    >
      {children}
    </div>
  );
}

function Section({
  label,
  title,
  children,
}: {
  label: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="py-14" style={{ borderTop: "1px solid var(--border)" }}>
      <p className={SECTION_LABEL}>{label}</p>
      <h2 className="mt-4 text-xl font-medium tracking-tight text-ivory sm:text-2xl">{title}</h2>
      <div className="mt-5 max-w-2xl text-[14px] leading-relaxed text-steel">{children}</div>
    </section>
  );
}

const THRESHOLD_TABLE = [
  ["LOW", "σ below configured low band; estimated impact within tolerance; exit quote confirms feasible exit with slippage inside band."],
  ["MODERATE", "σ between low and high bands; or impact approaching tolerance; exit feasible but slippage near band edge."],
  ["HIGH", "σ above high band; or estimated impact beyond tolerance; or reverse-quote exit materially worse than entry."],
  ["INSUFFICIENT DATA", "Too few return observations, missing quotes, stale provenance beyond freshness window, or any required input unavailable. No classification is forced."],
];

export default function MethodologyPage() {
  return (
    <div className="mx-auto max-w-[900px] px-6 py-20 lg:px-8">
      {/* Intro */}
      <p className={SECTION_LABEL}>Methodology</p>
      <h1 className="mt-5 text-3xl font-medium leading-tight tracking-tight text-ivory sm:text-4xl">
        The math, stated in full.
      </h1>
      <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-steel">
        ZYQTRA is a descriptive and pre-trade risk tool. Everything below is a measurement of past
        or present market state. <strong className="text-ivory">ZYQTRA makes no prediction
        claims</strong> — no forecast of future prices, no implied expected return, no probability
        of direction. Where data is insufficient, the terminal reports that instead of extrapolating.
      </p>

      <div className="mt-12">
        {/* Log returns */}
        <Section label="01 · Returns" title="Log returns">
          <p>
            All return computations use log returns, defined over consecutive price observations
            P<sub>t</sub> and P<sub>t−1</sub>:
          </p>
          <Formula>{"r_t = ln(P_t / P_(t-1))"}</Formula>
          <p>
            Log returns are used because they are additive across time (multi-period log return is
            the sum of single-period log returns) and are symmetric with respect to gains and losses
            in percentage terms. The sampling interval of P<sub>t</sub> — hourly, 4-hourly, daily —
            is always disclosed alongside any figure derived from it.
          </p>
        </Section>

        {/* Volatility */}
        <Section label="02 · Volatility" title="Standard deviation, annualized by interval">
          <p>
            Volatility is the sample standard deviation of log returns, annualized by the number of
            sampling intervals N in one year:
          </p>
          <Formula>σ_annual = StdDev(r_t) × √N</Formula>
          <p>
            N is determined by the interval actually used — for example N = 8,760 for hourly data,
            N = 2,190 for 4-hourly data and N = 365 for daily data. Figures computed at different
            intervals are therefore stated on a common annualized scale, and the interval used is
            always shown. A minimum observation count is enforced: below it, the terminal returns
            INSUFFICIENT DATA rather than a statistically meaningless σ.
          </p>
        </Section>

        {/* Price impact */}
        <Section label="03 · Price impact" title="Relative execution deviation">
          <p>
            Price impact measures how far the achieved execution price deviates from a stated
            reference price (the pre-trade mid or quote), in percent:
          </p>
          <Formula>impact % = |Execution − Reference| / Reference × 100</Formula>
          <p>
            In the Trading Execution module, the Execution price is obtained from a live Jupiter
            lite-api quote for the intended size, and the Reference price is the comparable quote at
            the pre-trade state. Impact is reported as a magnitude (absolute value): the terminal is
            direction-agnostic about adverse selection and does not treat favorable deviation as a
            saving without noting the cause.
          </p>
        </Section>

        {/* Exit feasibility */}
        <Section label="04 · Exit feasibility" title="Reverse-quote validation">
          <p>
            An entry is only meaningful if it can be unwound. Exit feasibility is assessed by
            requesting a <em>reverse quote</em> — the quote for selling the resulting position back
            to the original asset, at current live routing — and comparing it to the entry:
          </p>
          <Formula>
            round_trip % = |Reverse_Output − Input| / Input × 100
          </Formula>
          <p>
            If the reverse quote is unavailable, fails, or the round-trip deviation exceeds the
            configured tolerance, the analysis cannot reach a LOW or MODERATE state: it is classified
            HIGH or, if quotes are entirely unavailable, INSUFFICIENT DATA. Exit feasibility is
            evaluated at simulation time and is not persisted as a guarantee — live routing changes.
          </p>
        </Section>

        {/* Risk classification */}
        <Section label="05 · Risk classification" title="Four states, configurable thresholds">
          <p>
            Every asset or trade analysis is assigned exactly one of four states. The boundaries
            between LOW, MODERATE and HIGH are configurable in Settings (σ bands, impact tolerance,
            round-trip tolerance, staleness window); the defaults below are illustrative:
          </p>
          <div className="mt-5 divide-y" style={{ borderColor: "var(--border)" }}>
            {THRESHOLD_TABLE.map(([state, def]) => (
              <div
                key={state}
                className="grid gap-2 py-4 md:grid-cols-[190px_1fr] md:gap-6"
                style={{ borderTop: "1px solid var(--border)" }}
              >
                <span
                  className={`tag font-mono-num h-fit text-[10px] status-${state.split(" ")[0].toLowerCase()}`}
                >
                  {state}
                </span>
                <span className="text-[13px] leading-relaxed text-steel">{def}</span>
              </div>
            ))}
          </div>
          <p className="mt-5">
            Classification is deterministic given the inputs and the configured thresholds —
            the same inputs and thresholds always produce the same state. Thresholds and the values
            that drove a classification are included in Reports.
          </p>
        </Section>

        {/* Provenance */}
        <Section label="06 · Provenance" title="Every datum carries its origin">
          <p>
            Each figure rendered in the terminal is accompanied by a provenance record with four
            fields, documented in full on the{" "}
            <Link href="/data-sources" className="text-accent hover:opacity-80">
              Data Sources
            </Link>{" "}
            page:
          </p>
          <Formula>source · endpoint · timestamp · freshness</Formula>
          <p>
            Freshness is measured against a configurable staleness window. Data outside the window
            is visually marked STALE and is excluded from classification — stale inputs yield
            INSUFFICIENT DATA, never a quietly degraded LOW/MODERATE/HIGH verdict.
          </p>
        </Section>

        {/* Limitations */}
        <Section label="07 · Limitations" title="What this methodology does not do">
          <ul className="list-disc space-y-2 pl-5">
            <li>No prediction of future prices or returns; historical volatility is not a forecast.</li>
            <li>
              Standard deviation assumes nothing about the return distribution beyond its sample;
              fat tails, regime shifts and gaps are not modeled.
            </li>
            <li>
              Impact estimates reflect the quoted route at simulation time, not executed fills; real
              execution may differ.
            </li>
            <li>
              Solana routing via the lite-api is indicative — it does not include priority fees,
              network congestion effects, or private-market flow.
            </li>
            <li>
              Nothing here is financial advice. ZYQTRA measures conditions; decisions remain with
              the operator.
            </li>
          </ul>
        </Section>
      </div>

      {/* CTA */}
      <div className="mt-16 flex flex-wrap gap-4 py-8" style={{ borderTop: "1px solid var(--border)" }}>
        <Link href="/terminal/overview" className="btn btn-primary">
          Explore Terminal
        </Link>
        <Link href="/data-sources" className="btn btn-ghost">
          Data Sources
        </Link>
      </div>
    </div>
  );
}
