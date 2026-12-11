"use client";

/**
 * DevnetDemoWalletAdapter — a locally-held devnet keypair adapter for the
 * devnet demonstration flow. The keypair never leaves the browser
 * (localStorage on the user's own machine); all signing is client-side.
 *
 * Import via the Settings page: paste a Solana JSON keypair (the 64-byte
 * `secretKey` array) — the same format produced by `solana-keygen`.
 */

import {
  BaseWalletAdapter,
  WalletReadyState,
  type SendTransactionOptions,
  type WalletName,
} from "@solana/wallet-adapter-base";
import {
  Connection,
  Keypair,
  VersionedTransaction,
  type Transaction,
  type TransactionVersion,
} from "@solana/web3.js";

const LOCAL_KEY = "zyqtra.devnet-demo-keypair";

export function loadDemoKeypairJson(json: string): Uint8Array | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  const arr = Array.isArray(parsed) ? parsed : (parsed as { secretKey?: unknown })?.secretKey;
  if (!Array.isArray(arr) || arr.length !== 64 || !arr.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
    return null;
  }
  return new Uint8Array(arr as number[]);
}

export function saveDemoKeypair(secretKey: Uint8Array): void {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(Array.from(secretKey)));
}

export function hasDemoKeypair(): boolean {
  return typeof window !== "undefined" && localStorage.getItem(LOCAL_KEY) !== null;
}

function readKeypair(): Keypair | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(LOCAL_KEY);
  if (!raw) return null;
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr) || arr.length !== 64) return null;
    return Keypair.fromSecretKey(new Uint8Array(arr));
  } catch {
    return null;
  }
}

export class DevnetDemoWalletAdapter extends BaseWalletAdapter {
  name = "Devnet Demo Wallet" as WalletName<"Devnet Demo Wallet">;
  url = "https://solana.com/docs";
  icon =
    "data:image/svg+xml;base64," +
    btoa(
      '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" rx="6" fill="#0A0D12"/><text x="16" y="21" font-size="14" fill="#B9A77E" text-anchor="middle" font-family="monospace">Z</text></svg>'
    );
  supportedTransactionVersions = new Set<TransactionVersion>(["legacy", 0]);
  readyState = WalletReadyState.Installed;

  private _connecting = false;
  private _keypair: Keypair | null = null;

  get publicKey() {
    return this._keypair?.publicKey ?? null;
  }

  get connecting(): boolean {
    return this._connecting;
  }

  async connect(): Promise<void> {
    this._connecting = true;
    try {
      const kp = readKeypair();
      if (!kp) {
        throw new Error(
          "No devnet demo keypair imported. Go to Settings and paste a devnet keypair JSON first."
        );
      }
      this._keypair = kp;
      this.emit("connect", kp.publicKey);
    } finally {
      this._connecting = false;
    }
  }

  async disconnect(): Promise<void> {
    this._keypair = null;
    this.emit("disconnect");
  }

  async signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T> {
    const kp = this._keypair ?? readKeypair();
    if (!kp) throw new Error("Devnet demo wallet has no imported keypair");
    if (tx instanceof VersionedTransaction) {
      tx.sign([kp]);
      return tx;
    }
    tx.sign(kp);
    return tx;
  }

  async signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]> {
    for (const tx of txs) await this.signTransaction(tx);
    return txs;
  }

  async sendTransaction<T extends Transaction | VersionedTransaction>(
    tx: T,
    connection: Connection,
    _options?: SendTransactionOptions
  ): Promise<string> {
    const signed = await this.signTransaction(tx);
    return connection.sendRawTransaction(signed.serialize());
  }
}
