const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

const BASE58_RE = new RegExp(`^[${ALPHABET}]{32,44}$`);

/** Solana public keys are base58, 32 bytes → 32–44 chars. */
export function isBase58Address(value: unknown): value is string {
  return typeof value === "string" && BASE58_RE.test(value);
}
