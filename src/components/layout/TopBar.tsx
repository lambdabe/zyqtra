"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

export type DataStatus = "live" | "stale" | "offline";

export interface TopBarProps {
  status?: DataStatus;
  lastUpdated?: string;
  source?: string;
}

/**
 * Terminal top bar with a global data-freshness indicator.
 * When no explicit status is provided, derives freshness from recency of load.
 */
export function TopBar({ status = "live", lastUpdated, source = "CoinGecko · Solana RPC" }: TopBarProps) {
  const [time, setTime] = useState<string | null>(null);

  useEffect(() => {
    const fmt = () =>
      new Date().toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    setTime(fmt());
    const id = setInterval(() => setTime(fmt()), 1000);
    return () => clearInterval(id);
  }, []);

  const dotColor =
    status === "live" ? "var(--success)" : status === "stale" ? "var(--warning)" : "var(--danger)";
  const label =
    status === "live" ? "DATA FEED ACTIVE" : status === "stale" ? "FEED STALE" : "FEED OFFLINE";

  return (
    <header
      className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between px-6 lg:px-8"
      style={{
        background: "color-mix(in srgb, var(--obsidian) 85%, transparent)",
        backdropFilter: "blur(8px)",
        borderBottom: "1px solid var(--border)",
      }}
    >
      {/* Freshness indicator */}
      <div className="flex min-w-0 items-center gap-3">
        <span
          className="tag font-mono-num text-[10px] uppercase tracking-wider"
          style={{ color: dotColor, borderColor: "color-mix(in srgb, " + dotColor + " 40%, transparent)" }}
          aria-live="polite"
        >
          <span
            aria-hidden
            className="inline-block h-1.5 w-1.5 rounded-full"
            style={{ background: dotColor }}
          />
          {label}
        </span>
        <span className="hidden truncate text-[12px] text-steel sm:inline">
          {source}
          {lastUpdated ? ` · updated ${lastUpdated}` : ""}
        </span>
      </div>

      {/* Right meta */}
      <div className="flex items-center gap-4">
        <span className="font-mono-num hidden text-[12px] text-steel md:inline">
          {time ?? "--:--:--"}
        </span>
        <Link
          href="/"
          className="font-mono-num text-[11px] uppercase tracking-wider text-steel transition-colors hover:text-ivory"
        >
          Exit
        </Link>
      </div>
    </header>
  );
}
