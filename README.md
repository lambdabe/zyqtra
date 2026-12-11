# ZYQTRA — Market Risk Intelligence

**Intelligence is power. Precision is control.**

ZYQTRA is a market risk intelligence terminal for Solana-oriented crypto traders. It connects market conditions, trade risk, and execution feasibility into one explainable, pre-trade decision workflow — built for the *Long Tail: Trading & Financial Markets with CoinGecko Data* track.

ZYQTRA does not sell predictions. ZYQTRA provides clarity before commitment.

## Live

- App: https://zyqtra.vercel.app (or the URL printed by the latest deploy)
- Source: https://github.com/lambdabe/zyqtra

## What it does

Five questions, one terminal:

1. **What is happening in the market?** — `/terminal/overview` & `/terminal/market`: total market cap, 24h change, dominance, market breadth (top 250 universe, documented), live asset tables with provenance.
2. **What is happening with this asset?** — `/terminal/assets`: search by name/symbol/ID; detail with price history (1/7/30/90d), annualized historical volatility, market activity, liquidity context, full data provenance.
3. **How risky is the market environment?** — documented breadth + volatility context; every metric states its universe, currency, and interval.
4. **What happens if I enter a position of this size?** — `/terminal/execution`: real Jupiter quote, price impact (provider-defined), disjoint fee breakdown, reverse-side exit quote, exit feasibility, deterministic 4-state risk classification with reasons.
5. **Can I exit?** — exit feasibility from an actual reverse-side quote; `insufficient_data` when it isn't available, never extrapolated.

**Trade Brief** (`/terminal/reports`): deterministic, byte-identical 14-section report preserving inputs, data snapshot, calculation versions, warnings, and provenance; exportable as Markdown.

## Solana wallet SDK & real swap execution (new — built from 1 Dec 2026)

ZYQTRA is not read-only: it executes real Solana trades, client-side.

- **Wallet connect** — `@solana/wallet-adapter` stack (Phantom, Solflare, and any
  Wallet-Standard wallet such as Backpack). The wallet modal lives in
  `/terminal/execution` and `/terminal/settings`.
- **Real DEX execution via Jupiter** — the Execution Simulator upgrades from
  "simulate" to "Execute Swap": the live Jupiter quote is sent to
  `/swap/v1/swap`, the returned versioned transaction is deserialized and
  **signed in the browser** (never on the server — the API route receives only
  the quote and a public key), then broadcast and confirmed via
  `getSignatureStatuses`, with a Solscan link. This covers every aggregated AMM
  Jupiter routes through: Raydium, Orca, Meteora, Pump.fun and more. The route
  transparency panel shows each leg with its AMM label before you sign.
- **Devnet demo wallet** — an in-app custom wallet adapter
  (`DevnetDemoWalletAdapter`). Paste a 64-byte Solana keypair JSON (the
  `solana-keygen` format) on `/terminal/settings`; it is stored only in your
  browser's `localStorage`, never leaves the client, and all signing stays
  client-side. Use it to demo the full connect → sign flow on devnet without a
  browser extension. Note: Jupiter's devnet API is currently unavailable, so
  devnet quoting/execution honestly reports `DEVNET_UNAVAILABLE` and disables
  execution rather than faking results. Mainnet execution works end to end.

## Data sources (all real, all attributed)

| Source | Use | Notes |
|---|---|---|
| CoinGecko Pro API | Global metrics, markets, search, market charts, coin detail | Server-side only, key never exposed; per-category TTL cache; provenance on every payload |
| Jupiter lite-api `/swap/v1/quote` | Entry + reverse exit quotes, price impact, routes | Keyless, live |
| Jupiter `/price/v3` | Reference prices | `/price/v2` is UA-blocked from Node — documented |
| Solana RPC (JSON-RPC, no SDK) | Read-only balances, token accounts | Public RPC; degrades honestly to `insufficient_data` |

Every metric carries: source, endpoint, retrieval timestamp, data timestamp, currency, calculation method, and freshness (`live` / `stale` / `insufficient_data` + reason code).

## Quant engine (`src/lib/quant/`)

Deterministic and versioned (`CALC_VERSION` per module):

- **Returns**: `r_t = ln(P_t / P_{t-1})` — validated positive prices, ordered timestamps, duplicate dedupe.
- **Volatility**: `σ = StdDev(r_t) × √N`, hourly N=8760 / daily N=365, sample std (ddof=1).
- **Price impact**: Jupiter's provider-defined `priceImpactPct` and the computed `|Exec−Ref|/Ref` are tracked as separate definitions — never merged.
- **Execution cost**: disjoint components (impact × notional, flat network fee, platform fee). Slippage tolerance is not a cost.
- **Exit feasibility**: actual reverse quote; feasible/marginal/infeasible bands from configurable thresholds (`src/config/risk-thresholds.ts`).
- **Risk engine**: rule-based, 4 states (LOW / MODERATE / HIGH CONCERN, INSUFFICIENT DATA), every reason quotes the threshold values used.

60 unit tests cover quant edge cases, simulation edge cases, data-integrity
failure modes, and the swap-tx route (validation, forwarding, upstream error
mapping). `npm test`.

## Honest limitations

- Live volatility via Jupiter is `insufficient_data` (lite API has no accessible price history endpoint); the pipeline is exercised via CoinGecko in asset pages and tests.
- Network fee is a flat 5000-lamport estimate (excludes priority fees).
- Public Solana RPC rate limits may degrade wallet reads to `insufficient_data`.
- Risk classification is a documented, configurable heuristic — not a prediction of future losses.

## Setup

```bash
npm install
cp .env.example .env.local   # add COINGECKO_API_KEY
npm run dev
```

Environment: `COINGECKO_API_KEY` (server-side only, CoinGecko Pro), `NEXT_PUBLIC_APP_URL`.

## Architecture

Next.js 15 (App Router) + TypeScript + Tailwind v4. Provider abstraction keeps external APIs out of UI: `coingecko.ts`, `jupiter.ts`, `solana.ts` behind typed envelopes `{ ok, data, error, provenance }`. Zod validation on every route. Secrets server-side only. See `/methodology` and `/data-sources` in the app for the full written documentation.

## Demo walkthrough

1. Landing → **Explore Terminal**
2. Overview: market cap, dominance, breadth with universe footnote
3. Market: live table + refresh
4. Asset Scanner: search "SOL" → detail → Price History (range selector) → Volatility → Provenance tabs
5. Execution Simulator: SOL / buy / 100 USDC → real Jupiter quote, impact, fees, reverse exit, risk classification with reasons
6. Connect wallet → **Execute Swap** → review route legs → sign in your wallet → confirmation + Solscan link (mainnet; real funds)
7. Devnet demo: paste keypair JSON in Settings → connect "Devnet Demo Wallet" (no extension needed)
8. Reports: generate Trade Brief → Copy as Markdown
9. `/methodology` + `/data-sources` for the transparency story
