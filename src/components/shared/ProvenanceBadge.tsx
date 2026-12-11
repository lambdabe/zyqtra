export interface ProvenanceBadgeProps {
  source: string;
  timestamp?: string;
  isStale?: boolean;
}

/**
 * Displays data provenance: origin, observation timestamp and freshness.
 * Used wherever market data is rendered so every figure is traceable.
 */
export function ProvenanceBadge({ source, timestamp, isStale = false }: ProvenanceBadgeProps) {
  return (
    <span
      className="tag font-mono-num text-[10px] uppercase tracking-wider"
      style={{
        color: isStale ? "var(--warning)" : "var(--steel)",
        borderColor: isStale
          ? "color-mix(in srgb, var(--warning) 40%, transparent)"
          : "var(--border)",
      }}
      title={
        isStale
          ? "Data older than freshness threshold — treat as indicative only"
          : "Data provenance"
      }
    >
      {isStale && (
        <span
          aria-hidden
          className="inline-block h-1.5 w-1.5 rounded-full"
          style={{ background: "var(--warning)" }}
        />
      )}
      {source}
      {timestamp ? ` · ${timestamp}` : ""}
      {isStale ? " · STALE" : ""}
    </span>
  );
}
