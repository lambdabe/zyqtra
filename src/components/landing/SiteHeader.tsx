import Link from "next/link";

const LINKS = [
  { href: "/product", label: "Product" },
  { href: "/methodology", label: "Methodology" },
  { href: "/data-sources", label: "Data Sources" },
];

export function SiteHeader() {
  return (
    <header
      className="sticky top-0 z-40"
      style={{
        background: "color-mix(in srgb, var(--obsidian) 88%, transparent)",
        backdropFilter: "blur(8px)",
        borderBottom: "1px solid var(--border)",
      }}
    >
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-6 lg:px-8">
        <Link
          href="/"
          className="font-mono-num text-[15px] font-semibold tracking-[0.28em] text-ivory"
        >
          ZYQTRA
        </Link>
        <nav className="hidden items-center gap-8 md:flex" aria-label="Site">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="text-[13px] text-steel transition-colors hover:text-ivory"
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <Link href="/terminal/overview" className="btn btn-primary">
          Explore Terminal
        </Link>
      </div>
    </header>
  );
}
