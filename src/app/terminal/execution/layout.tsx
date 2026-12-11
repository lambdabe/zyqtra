"use client";

import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletProviders } from "@/components/wallet/WalletProviders";

function WalletBar() {
  const { publicKey, connected } = useWallet();
  return (
    <div className="flex items-center justify-between gap-3 px-6 pt-4" style={{ maxWidth: 768, margin: "0 auto" }}>
      <div className="flex items-center gap-2">
        <span className="text-xs uppercase tracking-widest text-steel">Wallet</span>
        <span className="tag font-mono-num">
          {connected && publicKey ? `${publicKey.toBase58().slice(0, 6)}…${publicKey.toBase58().slice(-4)}` : "not connected"}
        </span>
      </div>
      <WalletMultiButton />
    </div>
  );
}

export default function ExecutionLayout({ children }: { children: React.ReactNode }) {
  return (
    <WalletProviders>
      <WalletBar />
      {children}
    </WalletProviders>
  );
}
