import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export function Panel({
  title,
  children,
  className,
  actions,
}: {
  title: string;
  children: ReactNode;
  className?: string;
  actions?: ReactNode;
}) {
  return (
    <section className={cn("card p-4", className)}>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xs uppercase tracking-widest text-steel">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function StateMessage({
  kind,
  message,
  hint,
}: {
  kind: "loading" | "error" | "empty";
  message: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
      <span
        className={cn(
          "text-sm font-medium",
          kind === "error" ? "text-[var(--danger)]" : kind === "loading" ? "text-accent" : "text-steel",
        )}
      >
        {kind === "loading" ? "Loading…" : kind === "error" ? "Error" : "No data"}
      </span>
      <p className="text-sm text-steel max-w-md">{message}</p>
      {hint ? <p className="text-xs text-steel/70 max-w-md">{hint}</p> : null}
    </div>
  );
}

const RISK_STYLES: Record<string, { label: string; color: string }> = {
  LOW_CONCERN: { label: "LOW CONCERN", color: "var(--success)" },
  MODERATE_CONCERN: { label: "MODERATE CONCERN", color: "var(--warning)" },
  HIGH_CONCERN: { label: "HIGH CONCERN", color: "var(--danger)" },
  INSUFFICIENT_DATA: { label: "INSUFFICIENT DATA", color: "var(--steel)" },
};

export function RiskStateBadge({ state }: { state: string }) {
  const s = RISK_STYLES[state] ?? RISK_STYLES.INSUFFICIENT_DATA;
  return (
    <span
      className="inline-block rounded px-2 py-1 text-xs font-semibold tracking-wide"
      style={{ color: s.color, border: `1px solid ${s.color}`, backgroundColor: "color-mix(in srgb, currentColor 0%, transparent)" }}
    >
      {s.label}
    </span>
  );
}

export function ProvenanceRow({ source, endpoint, retrievedAt }: { source: string; endpoint: string; retrievedAt: string }) {
  return (
    <p className="text-xs text-steel font-mono-num break-all">
      {source} · {endpoint} · retrieved {retrievedAt}
    </p>
  );
}

export const fmtUsd = (v: number | null | undefined) =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : `$${v.toLocaleString("en-US", { maximumFractionDigits: 6 })}`;

export const fmtPct = (v: number | null | undefined, digits = 4) =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : `${(v * 100).toFixed(digits)}%`;

export const fmtNum = (v: number | null | undefined) =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : v.toLocaleString("en-US", { maximumFractionDigits: 9 });
