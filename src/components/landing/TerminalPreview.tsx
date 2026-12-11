/**
 * Static, decorative mock of the ZYQTRA terminal interface.
 * Not a live component — purely illustrative of the product layout.
 */
export function TerminalPreview() {
  const series = [22, 30, 26, 34, 30, 42, 38, 46, 40, 52, 47, 44, 55, 50, 58, 53, 60, 56, 63, 59];

  return (
    <div className="card overflow-hidden" aria-hidden="true">
      {/* Title bar */}
      <div
        className="flex items-center justify-between px-4 py-2.5"
        style={{ borderBottom: "1px solid var(--border)", background: "var(--slate)" }}
      >
        <div className="flex items-center gap-2">
          <span className="font-mono-num text-[11px] tracking-[0.24em] text-ivory">ZYQTRA</span>
          <span className="font-mono-num text-[10px] text-steel">/ EXECUTION SIMULATOR</span>
        </div>
        <span className="tag font-mono-num text-[10px] status-low">DATA FEED ACTIVE</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_240px]">
        {/* Main pane */}
        <div className="px-5 py-5">
          <div className="flex items-baseline justify-between">
            <div>
              <p className="font-mono-num text-[11px] uppercase tracking-wider text-steel">
                Price impact estimate
              </p>
              <p className="font-mono-num mt-1 text-[28px] font-semibold text-ivory">
                0.42<span className="text-[16px] text-steel">%</span>
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono-num text-[11px] uppercase tracking-wider text-steel">
                Annualized σ (1h)
              </p>
              <p className="font-mono-num mt-1 text-[20px] text-ivory">68.3%</p>
            </div>
          </div>

          {/* Sparkline */}
          <div className="mt-5 flex h-16 items-end gap-[3px]">
            {series.map((v, i) => (
              <span
                key={i}
                className="flex-1 rounded-sm"
                style={{
                  height: `${(v / 63) * 100}%`,
                  background:
                    i === series.length - 4
                      ? "var(--champagne)"
                      : "color-mix(in srgb, var(--steel) 55%, transparent)",
                }}
              />
            ))}
          </div>

          {/* Classification row */}
          <div
            className="mt-5 flex flex-wrap items-center gap-3 px-3 py-2.5 rounded-md"
            style={{ background: "var(--obsidian)", border: "1px solid var(--border)" }}
          >
            <span className="tag font-mono-num text-[10px] status-moderate">MODERATE</span>
            <span className="text-[12px] text-steel">
              Exit feasibility verified against reverse quote · slippage within configured band
            </span>
          </div>
        </div>

        {/* Side panel */}
        <div
          className="border-t px-4 py-4 md:border-l md:border-t-0"
          style={{ borderColor: "var(--border)", background: "var(--graphite)" }}
        >
          <p className="font-mono-num mb-3 text-[10px] uppercase tracking-[0.18em] text-steel">
            Provenance
          </p>
          {[
            ["Source", "CoinGecko Pro"],
            ["Endpoint", "/market_chart"],
            ["Quotes", "Jupiter lite-api"],
            ["Freshness", "42s"],
          ].map(([k, v]) => (
            <div
              key={k}
              className="flex items-center justify-between py-1.5"
              style={{ borderBottom: "1px solid var(--border)" }}
            >
              <span className="text-[11px] text-steel">{k}</span>
              <span className="font-mono-num text-[11px] text-ivory">{v}</span>
            </div>
          ))}
          <div className="mt-4">
            <p className="font-mono-num mb-2 text-[10px] uppercase tracking-[0.18em] text-steel">
              Risk state
            </p>
            <div className="flex flex-col gap-1.5">
              {[
                ["LOW", "success", false],
                ["MODERATE", "warning", true],
                ["HIGH", "danger", false],
                ["INSUFFICIENT DATA", "steel", false],
              ].map(([label, color, active]) => (
                <div key={String(label)} className="flex items-center gap-2">
                  <span
                    className="inline-block h-1.5 w-1.5 rounded-full"
                    style={{
                      background: active ? `var(--${color})` : "var(--border)",
                    }}
                  />
                  <span
                    className="font-mono-num text-[10px]"
                    style={{ color: active ? `var(--${color})` : "var(--steel)" }}
                  >
                    {label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Disclaimer strip */}
      <div
        className="px-5 py-2"
        style={{ borderTop: "1px solid var(--border)" }}
      >
        <p className="text-[10px] text-steel">
          Illustrative interface. Figures shown are sample values, not market data.
        </p>
      </div>
    </div>
  );
}
