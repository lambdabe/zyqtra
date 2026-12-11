"use client";

/**
 * Import UI for the in-app Devnet Demo Wallet. The keypair JSON (solana-keygen
 * format: a 64-byte secretKey array, or {"secretKey": [...]}) is stored ONLY in
 * this browser's localStorage under "zyqtra.devnet-demo-keypair" — it never
 * leaves the client. All transaction signing happens client-side; the server
 * never sees the private key.
 */

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { Keypair } from "@solana/web3.js";
import { loadDemoKeypairJson, saveDemoKeypair } from "./DevnetDemoWalletAdapter";

const LOCAL_KEY = "zyqtra.devnet-demo-keypair";

export function DevnetDemoWalletImport() {
  const wallet = useWallet();
  const [json, setJson] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [stored, setStored] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.localStorage.getItem(LOCAL_KEY) !== null : false,
  );
  const [address, setAddress] = useState<string | null>(null);

  function handleImport() {
    setStatus(null);
    try {
      const secret = loadDemoKeypairJson(json);
      if (!secret) throw new Error("expected a 64-byte secretKey array (solana-keygen JSON format)");
      const kp = Keypair.fromSecretKey(secret);
      saveDemoKeypair(secret);
      setAddress(kp.publicKey.toBase58());
      setStored(true);
      setStatus("Imported. Select 'Devnet Demo Wallet' in the wallet menu to connect.");
      setJson("");
    } catch (err) {
      setStatus(err instanceof Error ? `Invalid keypair JSON: ${err.message}` : "Invalid keypair JSON.");
    }
  }

  function handleRemove() {
    window.localStorage.removeItem(LOCAL_KEY);
    setStored(false);
    setAddress(null);
    setStatus("Demo keypair removed from this browser.");
  }

  const connectedName = wallet.wallet?.adapter.name;
  const isDemo = connectedName === "Devnet Demo Wallet";

  return (
    <div className="space-y-3">
      <p className="text-xs text-steel">
        Devnet demo wallet: paste the keypair JSON here to load it into THIS browser only. The
        secret key is stored in localStorage and never leaves your machine — all signing is
        client-side. Devnet use only.
      </p>
      {stored && (
        <p className="text-xs font-mono-num">
          Stored keypair in this browser{address ? `: ${address}` : ""}.
        </p>
      )}
      <textarea
        className="input w-full font-mono-num text-xs"
        rows={3}
        placeholder='[12,34,...]  or  {"secretKey":[12,34,...]}'
        value={json}
        onChange={(e) => setJson(e.target.value)}
      />
      <div className="flex gap-2">
        <button className="btn btn-primary text-xs" onClick={handleImport} disabled={!json.trim()}>
          Import keypair
        </button>
        {stored && (
          <button className="btn btn-ghost text-xs" onClick={handleRemove}>
            Remove
          </button>
        )}
      </div>
      {isDemo && wallet.connected && (
        <p className="text-xs text-success">
          Connected as Devnet Demo Wallet ({wallet.publicKey?.toBase58()}).
        </p>
      )}
      {status && <p className="text-xs">{status}</p>}
    </div>
  );
}
