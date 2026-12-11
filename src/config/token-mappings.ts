import COINGECKO from "./coingecko.json";

export type TokenMapping = {
  coingeckoId: string;
  symbol: string;
  name: string;
  network: string;
  solanaMint: string | null;
};

export function lookupMapping(coingeckoId: string): TokenMapping | null {
  return (COINGECKO as TokenMapping[]).find((m) => m.coingeckoId === coingeckoId) ?? null;
}

export function lookupByMint(mint: string): TokenMapping | null {
  return (COINGECKO as TokenMapping[]).find((m) => m.solanaMint === mint) ?? null;
}

export const SOL_MINT = "So11111111111111111111111111111111111111112";
