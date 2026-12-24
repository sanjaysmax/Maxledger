import { packLedger, unpackLedger, storedBytes } from "./cloudCodec";
import { decodeLedger, encodeLedger } from "../data/ledgerFormat";

/** How a ledger is prepared for, read from, and compared in the cloud. */

/**
 * Recursively removes undefined values before sending data to the cloud.
 * Undefined object properties are omitted; undefined array entries become null.
 */
export function removeUndefined(value: unknown): unknown {
  if (value === undefined) {
    return null;
  }

  if (value === null || typeof value !== "object") {
    return value;
  }

  if (value instanceof Date) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(item => (item === undefined ? null : removeUndefined(item)));
  }

  const cleaned: Record<string, unknown> = {};

  for (const [key, item] of Object.entries(value)) {
    if (item !== undefined) {
      cleaned[key] = removeUndefined(item);
    }
  }

  return cleaned;
}

/** Supabase stores the ledger as jsonb, so this is a safety cap, not a database limit. */
const CLOUD_LIMIT_BYTES = 20_000_000;

/**
 * Cleans a ledger, packs it (gzip + base64 when large) and checks the size
 * that will actually be stored. The limit applies after compression.
 */
export async function prepareForCloud(
  data: unknown,
  options: { compress?: boolean } = {}
): Promise<{ stored: unknown; bytes: number }> {
  // Backups are always compressed (about half the space). The live ledger stays
  // plain until it is large, so it remains easy to inspect.
  const stored = await packLedger(
    encodeLedger(removeUndefined(data)),
    options.compress ? 0 : undefined
  );
  const bytes = storedBytes(stored);

  if (bytes > CLOUD_LIMIT_BYTES) {
    throw new Error(
      `Your ledger is ${Math.round(bytes / 1024)} KB after compression, over the 20 MB cloud limit. Export a backup and remove old entries.`
    );
  }

  return { stored, bytes };
}

/** A stored `data` value back into a ledger in rupees. Reads old and new data. */
export async function readStoredLedger(stored: unknown): Promise<unknown> {
  return decodeLedger(await unpackLedger(stored));
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }

  if (Array.isArray(value)) {
    return "[" + value.map(stableStringify).join(",") + "]";
  }

  const record = value as Record<string, unknown>;

  return (
    "{" +
    Object.keys(record)
      .sort()
      .map(key => JSON.stringify(key) + ":" + stableStringify(record[key]))
      .join(",") +
    "}"
  );
}
