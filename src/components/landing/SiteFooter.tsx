import Link from "next/link";

export function SiteFooter() {
  return (
    <footer style={{ borderTop: "1px solid var(--border)" }}>
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-6 py-12 md:flex-row md:items-start md:justify-between lg:px-8">
        <div>
          <p className="font-mono-num text-[14px] font-semibold tracking-[0.28em] text-ivory">
            ZYQTRA
          </p>
          <p className="mt-3 max-w-xs text-[12px] leading-relaxed text-steel">
            Market risk intelligence. Intelligence is power. Precision is control.
          </p>
        </div>
        <nav className="flex gap-10" aria-label="Footer">
          <div className="flex flex-col gap-2.5">
            <p className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-steel">
              Site
            </p>
            <Link href="/product" className="text-[13px] text-steel hover:text-ivory">
              Product
            </Link>
            <Link href="/methodology" className="text-[13px] text-steel hover:text-ivory">
              Methodology
            </Link>
            <Link href="/data-sources" className="text-[13px] text-steel hover:text-ivory">
              Data Sources
            </Link>
          </div>
          <div className="flex flex-col gap-2.5">
            <p className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-steel">
              Terminal
            </p>
            <Link href="/terminal/overview" className="text-[13px] text-steel hover:text-ivory">
              Overview
            </Link>
            <Link href="/terminal/execution" className="text-[13px] text-steel hover:text-ivory">
              Execution Simulator
            </Link>
          </div>
        </nav>
      </div>
      <div style={{ borderTop: "1px solid var(--border)" }}>
        <div className="mx-auto flex max-w-[1200px] flex-col gap-1 px-6 py-5 text-[11px] text-steel md:flex-row md:justify-between lg:px-8">
          <span>© {new Date().getFullYear()} ZYQTRA. All rights reserved.</span>
          <span>
            Nothing on this site constitutes financial advice or a forecast of future prices.
          </span>
        </div>
      </div>
    </footer>
  );
}
