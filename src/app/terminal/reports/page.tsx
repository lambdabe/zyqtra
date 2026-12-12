"use client";

import { useEffect, useState } from "react";
import { Panel, RiskStateBadge, StateMessage } from "@/components/execution/panels";

interface Section {
  n: number;
  title: string;
  status: string;
  lines: string[];
}

interface Brief {
  title: string;
  CALC_VERSIONS: Record<string, string>;
  params: Record<string, unknown>;
  simulatedAt: string | null;
  generatedAt: string;
  sections: Section[];
  warnings: string[];
  provenance: Array<{ source: string; endpoint: string; retrievedAt: string }>;
}

interface StoredSim {
  snapshot: Record<string, unknown>;
  params: Record<string, unknown>;
  asset?: { symbol?: string | null };
  savedAt: string;
}

const KEY = "zyqtra:last-simulation";

function toMarkdown(brief: Brief): string {
  const lines: string[] = [`# ${brief.title}`, ""];
  lines.push(`- Simulated at: ${brief.simulatedAt ?? "unknown"}`);
  lines.push(`- Brief generated: ${brief.generatedAt}`);
  lines.push(`- CALC_VERSIONS: ${Object.entries(brief.CALC_VERSIONS).map(([k, v]) => `${k}=${v}`).join(", ")}`);
  lines.push("");
  for (const s of brief.sections) {
    lines.push(`## ${s.title}`);
    lines.push(`Status: ${s.status}`);
    for (const l of s.lines) lines.push(`- ${l}`);
    lines.push("");
  }
  return lines.join("\n");
}

export default function ReportsPage() {
  const [stored, setStored] = useState<StoredSim | null>(null);
  const [checked, setChecked] = useState(false);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setStored(JSON.parse(raw) as StoredSim);
    } catch {
      /* no stored simulation */
    }
    setChecked(true);
  }, []);

  const generate = async () => {
    if (!stored) return;
    setLoading(true);
    setError(null);
    setBrief(null);
    try {
      const res = await fetch("/api/reports/trade-brief", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ snapshot: stored.snapshot, params: stored.params, notes: [] }),
      });
      const json = await res.json();
      if (!res.ok || json.ok === false) {
        setError(json.errors?.join(" · ") ?? `Brief generation failed (HTTP ${res.status}).`);
      } else {
        setBrief(json.brief as Brief);
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  const copy = async () => {
    if (!brief) return;
    try {
      await navigator.clipboard.writeText(toMarkdown(brief));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Clipboard write failed — the browser blocked navigator.clipboard.");
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <h1 className="text-lg font-semibold text-accent">Trade Brief</h1>
      <p className="text-xs text-steel">
        Deterministic 14-section brief built from your most recent execution simulation (stored locally in this browser).
      </p>

      {checked && !stored ? (
        <Panel title="No simulation yet">
          <StateMessage
            kind="empty"
            message="Run an execution simulation first — its snapshot will appear here."
            hint="Go to Execution in the terminal, run a simulation, then return to Reports."
          />
        </Panel>
      ) : null}

      {stored ? (
        <Panel title="Snapshot source">
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-steel">Asset</dt>
            <dd className="font-mono-num break-all">{stored.asset?.symbol ?? String((stored.snapshot as Record<string, unknown>).asset ? ((stored.snapshot.asset as Record<string, unknown>).mint ?? "—") : "—")}</dd>
            <dt className="text-steel">Simulated at</dt>
            <dd className="font-mono-num">{String(stored.snapshot.simulatedAt ?? stored.savedAt)}</dd>
            <dt className="text-steel">Snapshot CALC_VERSION</dt>
            <dd className="font-mono-num">{String(stored.snapshot.CALC_VERSION ?? "unknown")}</dd>
          </dl>
          <button type="button" className="btn btn-primary mt-3" onClick={generate} disabled={loading}>
            {loading ? "Generating…" : "Generate Trade Brief"}
          </button>
          {error ? <p className="mt-2 text-xs text-[var(--danger)]">{error}</p> : null}
        </Panel>
      ) : null}

      {brief ? (
        <Panel
          title="Trade brief"
          actions={
            <button type="button" className="btn btn-ghost" onClick={copy}>
              {copied ? "Copied ✓" : "Copy as Markdown"}
            </button>
          }
        >
          <p className="text-xs text-steel font-mono-num">
            Snapshot: {brief.simulatedAt ?? "unknown"} · Brief generated: {brief.generatedAt} ·{" "}
            {Object.entries(brief.CALC_VERSIONS).map(([k, v]) => `${k}=${v}`).join(", ")}
          </p>
          <div className="mt-3 space-y-3">
            {brief.sections.map((s) => (
              <section key={s.n} className="border-t border-app pt-2">
                <h3 className="text-sm text-accent">{s.title}</h3>
                <p className="text-xs text-steel">status: {s.status}</p>
                <ul className="list-disc pl-5 text-xs break-all">
                  {s.lines.map((l, i) => <li key={i} className="break-all">{l}</li>)}
                </ul>
              </section>
            ))}
          </div>
        </Panel>
      ) : null}
    </div>
  );
}
