export interface LoadingStateProps {
  label?: string;
}

export function LoadingState({ label = "Loading" }: LoadingStateProps) {
  return (
    <div className="card flex flex-col items-center justify-center px-8 py-16 text-center">
      <div className="flex gap-1.5" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="h-1.5 w-1.5 animate-pulse rounded-full"
            style={{
              background: "var(--champagne)",
              animationDelay: `${i * 150}ms`,
            }}
          />
        ))}
      </div>
      <p className="font-mono-num mt-4 text-[11px] uppercase tracking-wider text-steel">
        {label}
      </p>
    </div>
  );
}
