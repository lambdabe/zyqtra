"use client";

import { useState } from "react";
import Link from "next/link";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";

export default function TerminalLayout({ children }: { children: React.ReactNode }) {
  const [navOpen, setNavOpen] = useState(false);

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <div className="hidden lg:block">
        <Sidebar />
      </div>

      {/* Mobile drawer */}
      {navOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            aria-label="Close navigation"
            className="absolute inset-0"
            style={{ background: "rgba(10,13,18,0.7)" }}
            onClick={() => setNavOpen(false)}
          />
          <div className="absolute inset-y-0 left-0">
            <Sidebar />
          </div>
        </div>
      )}

      {/* Main column (offset by fixed 236px sidebar on desktop) */}
      <div className="flex min-w-0 flex-1 flex-col lg:ml-[236px]">
        {/* Mobile top bar with hamburger */}
        <div
          className="flex h-16 items-center justify-between px-4 lg:hidden"
          style={{ borderBottom: "1px solid var(--border)", background: "var(--graphite)" }}
        >
          <button
            aria-label="Toggle navigation"
            aria-expanded={navOpen}
            className="btn btn-ghost px-3 py-2"
            onClick={() => setNavOpen((v) => !v)}
          >
            <span aria-hidden className="flex flex-col gap-[3px]">
              <span className="block h-[1.5px] w-4 bg-ivory" />
              <span className="block h-[1.5px] w-4 bg-ivory" />
              <span className="block h-[1.5px] w-4 bg-ivory" />
            </span>
          </button>
          <Link
            href="/"
            className="font-mono-num text-[14px] font-semibold tracking-[0.28em] text-ivory"
          >
            ZYQTRA
          </Link>
          <span className="w-10" aria-hidden />
        </div>

        {/* Desktop top bar */}
        <div className="hidden lg:block">
          <TopBar status="live" />
        </div>

        {/* Content */}
        <div className="flex-1 overflow-x-hidden px-6 py-6 lg:px-8 lg:py-8 xl:px-10">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </div>
      </div>
    </div>
  );
}
