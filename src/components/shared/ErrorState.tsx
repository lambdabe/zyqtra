export interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export function ErrorState({ title = "Data unavailable", message, onRetry }: ErrorStateProps) {
  return (
    <div className="card flex flex-col items-center justify-center px-8 py-16 text-center">
      <div
        className="mb-4 flex h-10 w-10 items-center justify-center rounded-full border"
        style={{
          borderColor: "color-mix(in srgb, var(--danger) 40%, transparent)",
          color: "var(--danger)",
        }}
        aria-hidden
      >
        <span className="font-mono-num text-sm">!</span>
      </div>
      <h3 className="text-sm font-medium text-ivory">{title}</h3>
      {message && (
        <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-steel">{message}</p>
      )}
      {onRetry && (
        <button className="btn btn-ghost mt-6" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}
