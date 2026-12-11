import { cn } from "@/lib/utils";

const CAPABILITIES = [
  {
    index: "01",
    title: "Market Regime Context",
    body: "Historical volatility computed from log returns, annualized by interval — so a 1-hour series and a daily series are stated on the same scale, with the method disclosed.",
  },
  {
    index: "02",
    title: "Asset Scanning",
    body: "Systematic screening across the Solana universe with explicit provenance on every figure: which endpoint, which moment, how fresh.",
  },
  {
    index: "03",
    title: "Execution Simulation",
    body: "Price impact measured as |Execution − Reference| / Reference against reverse-quote exit feasibility — before capital is committed, not after.",
  },
  {
    index: "04",
    title: "Risk Classification",
    body: "A four-state assessment — LOW, MODERATE, HIGH, INSUFFICIENT DATA — with configurable thresholds. INSUFFICIENT DATA is a first-class answer, not an error.",
  },
  {
    index: "05",
    title: "Exposure Ledger",
    body: "Position-level aggregation with the same risk vocabulary applied consistently across holdings, so risk is comparable rather than anecdotal.",
  },
  {
    index: "06",
    title: "Audit-Grade Reports",
    body: "Every report carries its provenance chain: source, endpoint, timestamp, freshness. If a number is stale, it says so.",
  },
];

export function CapabilitiesGrid() {
  return (
    <div className="grid grid-cols-1 gap-px sm:grid-cols-2 lg:grid-cols-3" style={{ background: "var(--border)" }}>
      {CAPABILITIES.map((c) => (
        <div key={c.index} className="px-6 py-8" style={{ background: "var(--obsidian)" }}>
          <p className={cn("font-mono-num text-[11px] tracking-widest text-accent")}>{c.index}</p>
          <h3 className="mt-4 text-[15px] font-medium text-ivory">{c.title}</h3>
          <p className="mt-2.5 text-[13px] leading-relaxed text-steel">{c.body}</p>
        </div>
      ))}
    </div>
  );
}
