"use client";

/**
 * Client-side fetch helper for the project's own API routes.
 * Parses the { ok, data, error, provenance } envelope and returns
 * a discriminated result — pages then render loading / error / empty states.
 */
export type ApiEnvelope<T> = {
  ok: boolean;
  data: T | null;
  error?: { status: number; reason: string; message?: string };
  provenance?: {
    source: string;
    endpoint: string;
    retrievedAt: string;
    currency: string;
    isStale: boolean;
  } | null;
};

export type ApiProvenance = {
  source: string;
  endpoint: string;
  retrievedAt: string;
  currency: string;
  isStale: boolean;
} | null;

export type ApiResult<T> =
  | { ok: true; data: T; provenance: ApiProvenance }
  | { ok: false; reason: string; message: string; status: number };

export async function apiGet<T>(url: string): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    const json = (await res.json()) as ApiEnvelope<T>;
    if (json.ok && json.data !== null) {
      return { ok: true, data: json.data, provenance: json.provenance ?? null };
    }
    return {
      ok: false,
      status: json.error?.status ?? res.status,
      reason: json.error?.reason ?? "unknown_error",
      message: json.error?.message ?? `API returned an error (${json.error?.reason ?? res.status})`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      reason: "network_error",
      message: err instanceof Error ? err.message : "Network request failed",
    };
  }
}
