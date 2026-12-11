"use client";

/**
 * Wallet + connection providers for the execution terminal.
 * Holds the DEVNET toggle state so the ConnectionProvider endpoint and the
 * swap-tx API route share one source of truth. All signing stays client-side.
 */

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-solflare";
import { DevnetDemoWalletAdapter } from "./DevnetDemoWalletAdapter";
// Wallet-Standard adapters (e.g. Backpack, Glow) are merged automatically by
// WalletProvider via @solana/wallet-standard-wallet-adapter-react — no manual
// StandardWalletAdapter registration is needed or exported in this version.
import "@solana/wallet-adapter-react-ui/styles.css";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import "./wallet-adapter-theme.css";

const MAINNET_RPC = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
const DEVNET_RPC = "https://api.devnet.solana.com";

interface DevnetContextValue {
  devnet: boolean;
  setDevnet: (v: boolean) => void;
  endpoint: string;
}

const DevnetContext = createContext<DevnetContextValue>({
  devnet: false,
  setDevnet: () => {},
  endpoint: MAINNET_RPC,
});

export function useDevnet() {
  return useContext(DevnetContext);
}

export function WalletProviders({ children }: { children: ReactNode }) {
  const [devnet, setDevnet] = useState(false);
  const endpoint = devnet ? DEVNET_RPC : MAINNET_RPC;

  const wallets = useMemo(
    () => [new PhantomWalletAdapter(), new SolflareWalletAdapter(), new DevnetDemoWalletAdapter()],
    [],
  );

  return (
    <DevnetContext.Provider value={{ devnet, setDevnet, endpoint }}>
      <ConnectionProvider endpoint={endpoint}>
        <WalletProvider wallets={wallets} autoConnect={false}>
          <WalletModalProvider>{children}</WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    </DevnetContext.Provider>
  );
}
