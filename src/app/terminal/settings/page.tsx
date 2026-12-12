import { Panel } from "@/components/execution/panels";
import { DevnetDemoWalletImport } from "@/components/wallet/DevnetDemoWalletImport";
import { RISK_THRESHOLDS } from "@/config/risk-thresholds";
import COINGECKO from "@/config/coingecko.json";

export const metadata = { title: "Settings — ZYQTRA Terminal" };

const P = (v: number) => `${(v * 100).toFixed(2)}%`;

export default function SettingsPage() {
  const solanaTokens = (COINGECKO as Array<{ symbol: string; solanaMint: string | null }>).filter(
    (t) => t.solanaMint !== null,
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <h1 className="text-lg font-semibold text-accent">Settings</h1>
      <p className="text-xs text-steel">Read-only view of current configuration. Values are fixed in code (src/config).</p>

      <Panel title="Execution defaults">
        <dl className="grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-steel">Default slippage tolerance</dt>
          <dd className="font-mono-num">{RISK_THRESHOLDS.dataFreshnessSeconds ? "0.50% (50 bps)" : "—"}</dd>
          <dt className="text-steel">Quote considered stale after</dt>
          <dd className="font-mono-num">{RISK_THRESHOLDS.dataFreshnessSeconds.stale}s</dd>
          <dt className="text-steel">Quote currency</dt>
          <dd className="font-mono-num">USDC (EPjFWdd5…Dt1v)</dd>
        </dl>
      </Panel>

      <Panel title="Risk thresholds (risk-v1)">
        <dl className="grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-steel">Price impact — moderate / high</dt>
          <dd className="font-mono-num">{P(RISK_THRESHOLDS.priceImpactPct.moderate)} / {P(RISK_THRESHOLDS.priceImpactPct.high)}</dd>
          <dt className="text-steel">Annualized volatility — moderate / high</dt>
          <dd className="font-mono-num">{P(RISK_THRESHOLDS.volatilityAnnualized.moderate)} / {P(RISK_THRESHOLDS.volatilityAnnualized.high)}</dd>
          <dt className="text-steel">Exit round-trip cost — moderate / high</dt>
          <dd className="font-mono-num">{P(RISK_THRESHOLDS.exitRoundTripCostPct.moderate)} / {P(RISK_THRESHOLDS.exitRoundTripCostPct.high)}</dd>
          <dt className="text-steel">Minimum route hops</dt>
          <dd className="font-mono-num">{RISK_THRESHOLDS.minRouteCount}</dd>
        </dl>
      </Panel>

      <Panel title="Data source status">
        <dl className="grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-steel">Jupiter lite API</dt>
          <dd className="font-mono-num">lite-api.jup.ag — quotes, token decimals, prices (/price/v3). Note: the lite price-history endpoint is UA-restricted, so volatility may report insufficient_data.</dd>
          <dt className="text-steel">Solana RPC</dt>
          <dd className="font-mono-num">api.mainnet-beta.solana.com — public, rate-limited; wallet reads may report insufficient_data</dd>
          <dt className="text-steel">Wallet signing</dt>
          <dd className="font-mono-num">Client-side only via injected wallets or the Devnet Demo Wallet (import below) — the server never sees private keys</dd>
        </dl>
      </Panel>

      <Panel title="Devnet demo wallet">
        <DevnetDemoWalletImport />
      </Panel>

      <Panel title={`Known Solana assets (${solanaTokens.length})`}>
        <ul className="text-sm font-mono-num space-y-1">
          {solanaTokens.map((t) => (
            <li key={t.symbol} className="flex flex-wrap justify-between gap-x-3">
              <span>{t.symbol}</span>
              <span className="text-steel text-xs break-all">{t.solanaMint}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
