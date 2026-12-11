import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/execution/swap-tx/route";

const realFetch = globalThis.fetch;

function jsonReq(body: unknown): Request {
  return new Request("http://localhost/api/execution/swap-tx", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const MINT = "So11111111111111111111111111111111111111112";
const QUOTE = {
  inputMint: MINT,
  outputMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  inAmount: "100000000",
  outAmount: "5608728",
  slippageBps: 50,
};

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("POST /api/execution/swap-tx", () => {
  it("rejects a body missing quote fields", async () => {
    const res = await POST(jsonReq({ quote: { inputMint: MINT }, userPublicKey: "4Nd1mBQtrMJVYVfKf2PJy9NZBCZGGkKmBcmcGChRBLT" }));
    expect(res.status).toBe(400);
    const json = (await res.json()) as { ok: boolean; errors: string[] };
    expect(json.ok).toBe(false);
    expect(json.errors.some((e) => e.includes("outputMint"))).toBe(true);
  });

  it("rejects an invalid base58 userPublicKey", async () => {
    const res = await POST(jsonReq({ quote: QUOTE, userPublicKey: "not!valid" }));
    expect(res.status).toBe(400);
  });

  it("forwards the quote and returns swapTransaction with provenance", async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => {
      expect(String(_url)).toContain("lite-api.jup.ag/swap/v1/swap");
      return new Response(JSON.stringify({ swapTransaction: "AbCdEf0123456789" }), { status: 200 });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await POST(jsonReq({ quote: QUOTE, userPublicKey: "4Nd1mBQtrMJVYVfKf2PJy9NZBCZGGkKmBcmcGChRBLT" }));
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; swapTransaction: string; provenance: { endpoint: string; network: string } };
    expect(json.ok).toBe(true);
    expect(json.swapTransaction).toBe("AbCdEf0123456789");
    expect(json.provenance.network).toBe("mainnet");
    expect(json.provenance.endpoint).toContain("lite-api.jup.ag");
    // wrapAndUnwrapSol must be requested and userPublicKey forwarded
    const sent = JSON.parse(String(fetchMock.mock.calls[0][1]!.body)) as Record<string, unknown>;
    expect(sent.wrapAndUnwrapSol).toBe(true);
    expect(sent.userPublicKey).toBe("4Nd1mBQtrMJVYVfKf2PJy9NZBCZGGkKmBcmcGChRBLT");
    expect(sent.quoteResponse).toEqual(QUOTE);
  });

  it("uses the devnet base and honest error when upstream fails in devnet mode", async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit): Promise<Response> => {
      throw new TypeError("fetch failed");
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await POST(jsonReq({ quote: QUOTE, userPublicKey: "4Nd1mBQtrMJVYVfKf2PJy9NZBCZGGkKmBcmcGChRBLT", devnet: true }));
    expect(res.status).toBe(502);
    const json = (await res.json()) as { ok: boolean; error: { code: string; message: string } };
    expect(json.ok).toBe(false);
    expect(json.error.code).toBe("DEVNET_UNAVAILABLE");
    expect(String(fetchMock.mock.calls[0][0])).toContain("api.devnet.jup.ag");
  });

  it("surfaces an upstream HTTP error as structured code", async () => {
    globalThis.fetch = vi.fn(async () => new Response("boom", { status: 500 })) as unknown as typeof fetch;
    const res = await POST(jsonReq({ quote: QUOTE, userPublicKey: "4Nd1mBQtrMJVYVfKf2PJy9NZBCZGGkKmBcmcGChRBLT" }));
    expect(res.status).toBe(502);
    const json = (await res.json()) as { error: { code: string } };
    expect(json.error.code).toBe("UPSTREAM_HTTP_ERROR");
  });
});
