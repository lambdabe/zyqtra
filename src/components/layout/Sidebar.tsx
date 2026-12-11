"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/terminal/overview", label: "Overview" },
  { href: "/terminal/market", label: "Market" },
  { href: "/terminal/assets", label: "Asset Scanner" },
  { href: "/terminal/execution", label: "Execution Simulator" },
  { href: "/terminal/exposure", label: "Exposure" },
  { href: "/terminal/reports", label: "Reports" },
  { href: "/terminal/settings", label: "Settings" },
];

export function Sidebar() {
  const pathname = usePathname();

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <aside
      className="fixed inset-y-0 left-0 z-30 flex w-[236px] flex-col border-r border-app"
      style={{ background: "var(--graphite)" }}
    >
      {/* Wordmark */}
      <div
        className="flex h-16 shrink-0 items-center px-5"
        style={{ borderBottom: "1px solid var(--border)" }}
      >
        <Link href="/" className="font-mono-num text-[15px] font-semibold tracking-[0.28em] text-ivory">
          ZYQTRA
        </Link>
      </div>

      {/* Primary nav */}
      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Terminal navigation">
        <p
          className="font-mono-num mb-2 px-2 text-[10px] font-medium uppercase tracking-[0.18em]"
          style={{ color: "var(--steel)" }}
        >
          Modules
        </p>
        <ul className="flex flex-col gap-0.5">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className="group relative flex items-center rounded-md px-2 py-2 text-[13px] transition-colors"
                  style={
                    active
                      ? { background: "var(--slate)", color: "var(--ivory)" }
                      : { color: "var(--steel)" }
                  }
                >
                  {active && (
                    <span
                      aria-hidden
                      className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full"
                      style={{ background: "var(--champagne)" }}
                    />
                  )}
                  <span className="ml-1.5">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Footer meta */}
      <div
        className="shrink-0 px-5 py-4"
        style={{ borderTop: "1px solid var(--border)" }}
      >
        <p className="font-mono-num text-[10px] tracking-wider text-steel">
          RISK INTELLIGENCE TERMINAL
        </p>
        <Link
          href="/methodology"
          className="font-mono-num mt-2 inline-block text-[10px] uppercase tracking-wider transition-colors hover:opacity-80"
          style={{ color: "var(--champagne)" }}
        >
          Methodology →
        </Link>
      </div>
    </aside>
  );
}
