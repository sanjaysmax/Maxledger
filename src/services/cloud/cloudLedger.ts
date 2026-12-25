import { supabase } from "./supabaseClient";
import { cloudUserId } from "./cloudAuth";
import { prepareForCloud, readStoredLedger, stableStringify } from "./cloudStored";

/** The live ledger: one versioned row for each account. */

export async function getCloudData(userId: string) {
  const id = await cloudUserId(userId);

  const { data, error } = await supabase
    .from("ledgers")
    .select("data, updated_at")
    .eq("user_id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  return {
    data: await readStoredLedger(data.data),
    updatedAt: data.updated_at as string
  };
}

function sameContent(stored: unknown, cloud: unknown): boolean {
  return (
    stableStringify(JSON.parse(JSON.stringify(stored))) ===
    stableStringify(JSON.parse(JSON.stringify(cloud)))
  );
}

type LedgerRow = { version: number; data?: unknown };

type Attempt<R> = { stored: unknown; unchanged?: boolean; result: R };

/**
 * The one way the ledger row is written. The write only goes through if nobody
 * saved in between (a version check); otherwise the row is read again and
 * `prepare` runs again on what is there now.
 */
async function writeVersioned<R>(
  id: string,
  columns: "version" | "data, version",
  prepare: (row: LedgerRow | null) => Promise<Attempt<R>>
): Promise<R> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error } = await supabase
      .from("ledgers")
      .select(columns)
      .eq("user_id", id)
      .maybeSingle();

    if (error) throw new Error(error.message);

    const row = data as LedgerRow | null;
    const { stored, unchanged, result } = await prepare(row);
    if (unchanged) return result;

    if (row) {
      const { data: updated, error: updateError } = await supabase
        .from("ledgers")
        .update({
          data: stored,
          version: Number(row.version) + 1,
          updated_at: new Date().toISOString()
        })
        .eq("user_id", id)
        .eq("version", row.version)
        .select("version");

      if (updateError) throw new Error(updateError.message);
      if (updated && updated.length > 0) return result;
    } else {
      const { error: insertError } = await supabase
        .from("ledgers")
        .insert({ user_id: id, data: stored });

      if (!insertError) return result;

      // 23505: another save created the row first. Read it and try again.
      if (insertError.code !== "23505") throw new Error(insertError.message);
    }
  }

  throw new Error("Cloud sync is busy right now. Please try again.");
}

/**
 * Reads the cloud copy and merges it with the local copy. If another device
 * saves at the same moment, its save is merged in instead of being overwritten.
 */
export async function saveCloudDataMerged<T>(
  userId: string,
  local: T,
  merge: (local: T, cloud: unknown) => T
): Promise<{ bytes: number; merged: T }> {
  const id = await cloudUserId(userId);

  return writeVersioned(id, "data, version", async row => {
    // If the cloud copy cannot be read, this throws and nothing is overwritten.
    const merged = row ? merge(local, await readStoredLedger(row.data)) : local;

    const { stored, bytes } = await prepareForCloud(merged);

    // Nothing new to upload: the merged copy is byte-for-byte what the cloud
    // already holds. Skip the write so the version is not bumped for no reason.
    // Keys are compared in sorted order, because Postgres jsonb does not keep
    // the order they were written in. The round trip through JSON drops
    // undefined values, as the database would.
    const unchanged = row !== null && sameContent(stored, row.data);

    return { stored, unchanged, result: { bytes, merged } };
  });
}

/**
 * Replaces the cloud ledger with `stored`, whatever is there now. The write is
 * version-checked, so two saves at once cannot overwrite each other unseen.
 */
export async function writeLedger(id: string, stored: unknown): Promise<void> {
  await writeVersioned(id, "version", async () => ({ stored, result: undefined }));
}
