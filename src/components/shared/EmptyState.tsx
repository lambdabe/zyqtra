export interface EmptyStateProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="card flex flex-col items-center justify-center px-8 py-16 text-center">
      <div
        className="mb-4 flex h-10 w-10 items-center justify-center rounded-full border border-app"
        style={{ borderColor: "var(--border)" }}
        aria-hidden
      >
        <span className="font-mono-num text-sm text-steel">∅</span>
      </div>
      <h3 className="text-sm font-medium text-ivory">{title}</h3>
      {description && (
        <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-steel">{description}</p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
