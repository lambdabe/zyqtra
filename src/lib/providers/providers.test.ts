import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchQuote, fetchPriceHistory, fetchTokenDecimals, JupiterError } from "@/lib/providers/jupiter";
import { getBalance, getParsedTokenAccountsByOwner, SolanaError } from "@/lib/providers/solana";

const realFetch = globalThis.fetch;

function mockFetchOnce(impl: (url: string, init?: RequestInit) => Promise<Response> | Response) {
  const fn = vi.fn(impl);
  globalThis.fetch = fn as unknown as typeof fetch;
  return fn;
}

function jsonRes(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const GOOD_QUOTE = {
  inputMint: "A",
  outputMint: "B",
  inAmount: "100",
  outAmount: "200",
  swapMode: "ExactIn",
  slippageBps: 50,
  priceImpactPct: "0.0001",
  routePlan: [{ percent: 100 }],
};

beforeEach(() => {});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("jupiter provider data integrity", () => {
  it("valid quote returns quote + provenance", async () => {
    const fn = mockFetchOnce(() => jsonRes(GOOD_QUOTE));
    const r = await fetchQuote({ inputMint: "A", outputMint: "B", amountRaw: "100", slippageBps: 50 });
    expect(r.quote.outAmount).toBe("200");
    expect(r.provenance.source).toBe("Jupiter");
    expect(r.provenance.retrievedAt).toBeTruthy();
    expect(fn.mock.calls[0][0]).toContain("/swap/v1/quote?inputMint=A");
  });

  it("timeout → JupiterError TIMEOUT", async () => {
    mockFetchOnce(() => new Promise((_resolve, reject) => {
      const err = new Error("aborted");
      err.name = "AbortError";
      reject(err);
    }));
    await expect(fetchQuote({ inputMint: "A", outputMint: "B", amountRaw: "1", slippageBps: 50 })).rejects.toMatchObject({
      name: "JupiterError",
      code: "TIMEOUT",
    });
  });

  it("HTTP error → JupiterError HTTP_ERROR with status", async () => {
    mockFetchOnce(() => jsonRes({ error: "rate limited" }, 503));
    await expect(fetchQuote({ inputMint: "A", outputMint: "B", amountRaw: "1", slippageBps: 50 })).rejects.toMatchObject({
      code: "HTTP_ERROR",
      httpStatus: 503,
    });
  });

  it("malformed non-JSON body → MALFORMED", async () => {
    mockFetchOnce(() => new Response("<html>", { status: 200 }));
    await expect(fetchQuote({ inputMint: "A", outputMint: "B", amountRaw: "1", slippageBps: 50 })).rejects.toMatchObject({ code: "MALFORMED" });
  });

  it("missing fields in quote response → MALFORMED listing them", async () => {
    mockFetchOnce(() => jsonRes({ inputMint: "A" }));
    const err = (await fetchQuote({ inputMint: "A", outputMint: "B", amountRaw: "1", slippageBps: 50 }).catch(
      (e: unknown) => e,
    )) as JupiterError;
    expect(err.code).toBe("MALFORMED");
    expect(err.message).toContain("outAmount");
  });

  it("invalid amountRaw rejected before any fetch", async () => {
    const fn = mockFetchOnce(() => jsonRes(GOOD_QUOTE));
    await expect(fetchQuote({ inputMint: "A", outputMint: "B", amountRaw: "-5", slippageBps: 50 })).rejects.toBeInstanceOf(JupiterError);
    await expect(fetchQuote({ inputMint: "A", outputMint: "B", amountRaw: "0", slippageBps: 50 })).rejects.toBeInstanceOf(JupiterError);
    expect(fn).not.toHaveBeenCalled();
  });

  it("price history: prices-array shape parsed and sorted; unknown shape → null", async () => {
    mockFetchOnce(() => jsonRes({ prices: [[3, 102], [1, 100]] }));
    const hist = await fetchPriceHistory("A");
    expect(hist?.map((o) => o.timestamp)).toEqual([1, 3]);

    mockFetchOnce(() => jsonRes({ unexpected: true }));
    expect(await fetchPriceHistory("A")).toBeNull();
  });

  it("token decimals from search", async () => {
    mockFetchOnce(() => jsonRes([{ id: "A", decimals: 6 }]));
    expect(await fetchTokenDecimals("A")).toBe(6);
  });
});

describe("solana provider data integrity", () => {
  it("getBalance parses JSON-RPC result", async () => {
    mockFetchOnce(() => jsonRes({ jsonrpc: "2.0", id: 1, result: { value: 42 } }));
    expect(await getBalance("addr")).toEqual({ lamports: 42 });
  });

  it("RPC error payload → SolanaError RPC_ERROR", async () => {
    mockFetchOnce(() => jsonRes({ jsonrpc: "2.0", id: 1, error: { message: "invalid param" } }));
    await expect(getBalance("addr")).rejects.toMatchObject({ name: "SolanaError", code: "RPC_ERROR" });
  });

  it("HTTP failure → RPC_ERROR", async () => {
    mockFetchOnce(() => jsonRes({}, 503));
    await expect(getBalance("addr")).rejects.toMatchObject({ code: "RPC_ERROR", message: /503/ });
  });

  it("connection failure → TIMEOUT code", async () => {
    mockFetchOnce(() => {
      const err = new Error("econnrefused");
      err.name = "AbortError";
      throw err;
    });
    await expect(getBalance("addr")).rejects.toMatchObject({ code: "TIMEOUT" });
  });

  it("parsed token accounts: both programs queried, same-mint accounts aggregated, malformed entries skipped", async () => {
    const account = (mint: string, amount: string, uiAmount: number | null) => ({
      account: { data: { parsed: { info: { mint, tokenAmount: { amount, decimals: 2, uiAmount } } } } },
    });
    const impl = (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { params?: unknown[] };
      const programId = (body.params?.[1] as { programId?: string } | undefined)?.programId;
      const value =
        programId === "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
          ? [account("M1", "10", 0.1), account("M2", "7", 0.07)]
          : [account("M1", "10", 0.1), { account: { data: { parsed: {} } } }];
      return jsonRes({ jsonrpc: "2.0", id: 1, result: { value } });
    };
    globalThis.fetch = vi.fn(impl) as unknown as typeof fetch;
    const holdings = await getParsedTokenAccountsByOwner("addr");
    // Same mint across programs aggregated (uiAmount re-derived downstream); malformed entry skipped.
    expect(holdings).toEqual([
      { mint: "M1", amountRaw: "20", decimals: 2, uiAmount: null },
      { mint: "M2", amountRaw: "7", decimals: 2, uiAmount: 0.07 },
    ]);
  });
});
