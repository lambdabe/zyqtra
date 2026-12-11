"use client";

/**
 * Execute Swap: fetches the assembled transaction from /api/execution/swap-tx,
 * shows a hard confirmation gate, signs client-side with the connected wallet
 * (VersionedTransaction), sends via Connection, and reports real on-chain
 * status by polling getSignatureStatuses. Never assumes success.
 */

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { Connection, VersionedTransaction } from "@solana/web3.js";
import { Panel } from "@/components/execution/panels";
import { useDevnet } from "@/components/wallet/WalletProviders";

export interface SwapQuoteInfo {
  quote: Record<string, unknown> & {
    inputMint: string;
    outputMint: string;
    inAmount: string;
    outAmount: string;
    slippageBps?: number;
    priceImpactPct?: string | number | null;
    routePlan?: unknown[];
  };
  assetSymbol: string | null;
  inputDecimals: number | null;
  outputDecimals: number | null;
}

type Phase = "idle" | "confirm" | "building" | "signing" | "sending" | "confirming" | "success" | "failed";

function fmtRaw(raw: string, decimals: number | null): string {
  const n = Number(raw);
  if (!Number.isFinite(n)) return raw;
  const d = decimals ?? 9;
  return (n / 10 ** d).toLocaleString("en-US", { maximumFractionDigits: Math.min(d, 9) });
}

export function SwapExecution({ quoteInfo }: { quoteInfo: SwapQuoteInfo | null }) {
  const { publicKey, signTransaction, connected, wallet } = useWallet();
  const { devnet } = useDevnet();
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);

  const canOffer = connected && quoteInfo !== null && !devnet;

  if (!connected) {
    return (
      <Panel title="Execute swap">
        <p className="text-xs text-steel">
          Connect a wallet to enable real execution. No transaction is ever built without an explicit confirmation.
        </p>
      </Panel>
    );
  }
  if (devnet) {
    return (
      <Panel title="Execute swap">
        <p className="text-xs text-[var(--warning)]">
          Execution disabled in devnet mode — Jupiter devnet API not responding, so no assembled devnet transaction can be fetched.
        </p>
      </Panel>
    );
  }
  if (!quoteInfo) {
    return (
      <Panel title="Execute swap">
        <p className="text-xs text-steel">Run a simulation first — execution uses the forward quote from the latest snapshot.</p>
      </Panel>
    );
  }

  const q = quoteInfo.quote;
  const impact = q.priceImpactPct !== null && q.priceImpactPct !== undefined ? Number(q.priceImpactPct) : null;

  const startConfirm = () => {
    setError(null);
    setPhase("confirm");
  };

  const execute = async () => {
    if (!publicKey || !signTransaction) return;
    setPhase("building");
    setError(null);
    setSignature(null);
    try {
      const res = await fetch("/api/execution/swap-tx", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ quote: q, userPublicKey: publicKey.toBase58(), devnet }),
      });
      const data = (await res.json()) as { ok: boolean; swapTransaction?: string; error?: { code: string; message: string }; errors?: string[] };
      if (!res.ok || !data.ok || !data.swapTransaction) {
        setPhase("failed");
        setError(data.error ? `${data.error.code}: ${data.error.message}` : (data.errors ?? ["swap-tx request failed"]).join(" · "));
        return;
      }

      setPhase("signing");
      const tx = VersionedTransaction.deserialize(Buffer.from(data.swapTransaction, "base64"));
      const signed = await signTransaction(tx);

      setPhase("sending");
      const connection = new Connection(devnet ? "https://api.devnet.solana.com" : "https://api.mainnet-beta.solana.com");
      const sig = await connection.sendRawTransaction(signed.serialize(), { skipPreflight: false, maxRetries: 3 });
      setSignature(sig);

      setPhase("confirming");
      const latest = await connection.getLatestBlockhash();
      const deadline = Date.now() + 90_000;
      let finalState: "success" | "failed" = "failed";
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 2000));
        const statuses = await connection.getSignatureStatuses([sig], { searchTransactionHistory: true });
        const st = statuses?.value?.[0];
        if (st) {
          if (st.err) {
            setError(`Transaction failed on-chain: ${JSON.stringify(st.err)}`);
            finalState = "failed";
            break;
          }
          if (st.confirmationStatus === "confirmed" || st.confirmationStatus === "finalized") {
            finalState = "success";
            break;
          }
        }
      }
      if (finalState === "success") {
        setPhase("success");
      } else if (finalState === "failed") {
        if (!error) setError("Transaction not confirmed within 90s — check Solscan for its actual status.");
        setPhase("failed");
      }
    } catch (e) {
      setPhase("failed");
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const clusterQs = devnet ? "?cluster=devnet" : "?cluster=mainnet";
  const busy = phase === "building" || phase === "signing" || phase === "sending" || phase === "confirming";

  return (
    <Panel title="Execute swap">
      {phase === "confirm" ? (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-[var(--danger)] uppercase tracking-widest">
            ⚠ Real on-chain trade on {devnet ? "devnet" : "mainnet"} — this will move real funds.
          </p>
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-steel">You pay</dt>
            <dd className="font-mono-num">{fmtRaw(q.inAmount, quoteInfo.inputDecimals)}</dd>
            <dt className="text-steel">You receive (min expected)</dt>
            <dd className="font-mono-num">
              {fmtRaw(q.outAmount, quoteInfo.outputDecimals)} {quoteInfo.assetSymbol ?? ""}
            </dd>
            <dt className="text-steel">Price impact (Jupiter)</dt>
            <dd className="font-mono-num">{impact !== null && Number.isFinite(impact) ? `${(impact * 100).toFixed(4)}%` : "—"}</dd>
            <dt className="text-steel">Slippage tolerance</dt>
            <dd className="font-mono-num">{typeof q.slippageBps === "number" ? `${(q.slippageBps / 100).toFixed(2)}%` : "—"}</dd>
            <dt className="text-steel">Wallet</dt>
            <dd className="font-mono-num">{wallet?.adapter?.name ?? "connected"} · {publicKey?.toBase58().slice(0, 8)}…</dd>
          </dl>
          <div className="flex gap-2">
            <button type="button" className="btn btn-primary" onClick={execute} disabled={busy}>
              Confirm &amp; sign
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setPhase("idle")} disabled={busy}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-steel">
            Signs with your connected wallet only. Server never sees private keys.
          </p>
          {phase === "idle" ? (
            <button type="button" className="btn btn-primary" onClick={startConfirm}>
              Execute swap
            </button>
          ) : null}
          {busy ? <p className="text-xs text-accent">{phase}…</p> : null}
          {phase === "success" && signature ? (
            <p className="text-xs text-[var(--success)]">
              Transaction confirmed on-chain.{" "}
              <a className="underline" href={`https://solscan.io/tx/${signature}${clusterQs}`} target="_blank" rel="noreferrer">
                View on Solscan
              </a>
            </p>
          ) : null}
          {phase === "failed" ? (
            <p className="text-xs text-[var(--danger)]">
              {error ?? "Swap failed."}
              {signature ? (
                <>
                  {" "}
                  <a className="underline" href={`https://solscan.io/tx/${signature}${clusterQs}`} target="_blank" rel="noreferrer">
                    Check on Solscan
                  </a>
                </>
              ) : null}
            </p>
          ) : null}
          {phase === "idle" && error ? <p className="text-xs text-[var(--danger)]">{error}</p> : null}
          {signature ? (
            <p className="text-xs text-steel font-mono-num">signature: {signature.slice(0, 24)}…</p>
          ) : null}
        </div>
      )}
    </Panel>
  );
}
