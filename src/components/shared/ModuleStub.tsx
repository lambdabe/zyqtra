import Link from "next/link";
import { EmptyState } from "@/components/shared/EmptyState";

/**
 * Placeholder for terminal modules whose data integration is owned elsewhere.
 */
export function ModuleStub({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-col gap-8">
      <div>
        <p className="font-mono-num text-[10px] uppercase tracking-[0.22em] text-steel">
          ZYQTRA Terminal
        </p>
        <h1 className="mt-3 text-2xl font-medium tracking-tight text-ivory">{title}</h1>
        {description && <p className="mt-2 max-w-xl text-[14px] text-steel">{description}</p>}
      </div>
      <EmptyState
        title="Module loading — data integration pending"
        description="This module is under active construction. Figures, provenance and risk states will appear here once the data layer is connected."
        action={
          <Link href="/terminal/overview" className="btn btn-ghost">
            Back to Overview
          </Link>
        }
      />
    </div>
  );
}
