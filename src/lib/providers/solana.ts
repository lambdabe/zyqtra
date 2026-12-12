/**
 * Solana RPC client — plain JSON-RPC 2.0 over fetch, no SDK.
 * Public RPC (api.mainnet-beta.solana.com) is rate-limited and token-account
 * queries can fail; callers must handle errors as insufficient_data.
 */

const RPC_URL = "https://api.mainnet-beta.solana.com";
const TIMEOUT_MS = 15_000;

export class SolanaError extends Error {
  constructor(
    public code: "TIMEOUT" | "RPC_ERROR" | "MALFORMED",
    message: string,
  ) {
    super(message);
    this.name = "SolanaError";
  }
}

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(RPC_URL, {
      method: "POST",
      signal: controller.signal,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
  } catch {
    clearTimeout(timer);
    throw new SolanaError("TIMEOUT", `Solana RPC ${method} timed out or connection failed`);
  }
  clearTimeout(timer);
  if (!res.ok) {
    throw new SolanaError("RPC_ERROR", `Solana RPC ${method} HTTP ${res.status}`);
  }
  let json: { result?: T; error?: { message?: string } };
  try {
    json = await res.json();
  } catch {
    throw new SolanaError("MALFORMED", `Solana RPC ${method} returned non-JSON body`);
  }
  if (json.error) {
    throw new SolanaError("RPC_ERROR", `Solana RPC ${method}: ${json.error.message ?? "unknown RPC error"}`);
  }
  if (json.result === undefined) {
    throw new SolanaError("MALFORMED", `Solana RPC ${method} response missing result`);
  }
  return json.result;
}

export async function getBalance(address: string): Promise<{ lamports: number }> {
  const result = await rpc<{ value: number }>("getBalance", [address]);
  return { lamports: result.value };
}

export interface TokenHolding {
  mint: string;
  amountRaw: string;
  decimals: number;
  uiAmount: number | null;
}

export async function getParsedTokenAccountsByOwner(address: string): Promise<TokenHolding[]> {
  // Query BOTH token programs (SPL Token + Token-2022) and aggregate per mint.
  const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
  const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
  const byMint = new Map<string, TokenHolding>();
  const programs: Array<{ programId: string; label: string }> = [
    { programId: TOKEN_PROGRAM, label: "spl-token" },
    { programId: TOKEN_2022, label: "token-2022" },
  ];
  const failures: string[] = [];
  const results = await Promise.allSettled(
    programs.map(async ({ programId, label }) => {
      const result = await rpc<{
        value: Array<{
          account: {
            data: {
              parsed?: {
                info?: { mint?: string; tokenAmount?: { amount?: string; decimals?: number; uiAmount?: number | null } };
              };
            };
          };
        }>;
      }>("getTokenAccountsByOwner", [address, { programId }, { encoding: "jsonParsed", commitment: "confirmed" }]);
      if (!Array.isArray(result?.value)) throw new SolanaError("MALFORMED", `Solana RPC (${label}) response missing value array`);
      return result.value;
    }),
  );
  results.forEach((r, i) => {
    if (r.status === "rejected") {
      failures.push(`${programs[i].label}: ${r.reason instanceof SolanaError ? `${r.reason.code}: ${r.reason.message}` : String(r.reason)}`);
      return;
    }
    for (const acc of r.value) {
      const info = acc?.account?.data?.parsed?.info;
      if (!info?.mint || !info?.tokenAmount?.amount) continue;
      const amountRaw = info.tokenAmount.amount;
      const existing = byMint.get(info.mint);
      if (existing) {
        try {
          existing.amountRaw = (BigInt(existing.amountRaw) + BigInt(amountRaw)).toString();
          existing.uiAmount = null; // aggregate: uiAmount re-derived by caller from amountRaw+decimals
        } catch {
          existing.uiAmount = null;
        }
      } else {
        byMint.set(info.mint, {
          mint: info.mint,
          amountRaw,
          decimals: info.tokenAmount.decimals ?? 0,
          uiAmount: info.tokenAmount.uiAmount ?? null,
        });
      }
    }
  });
  if (byMint.size === 0 && failures.length === programs.length) {
    throw new SolanaError("RPC_ERROR", `Solana RPC getTokenAccountsByOwner failed for all token programs: ${failures.join(" | ")}`);
  }
  return [...byMint.values()];
}
