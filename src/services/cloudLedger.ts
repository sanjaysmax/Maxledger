import { supabase } from "./supabaseClient";
import { cloudUserId } from "./cloudAuth";
import { prepareForCloud, readStoredLedger, stableStringify } from "./cloudStored";

/** The live ledger: one versioned row for each account. */

export async function getCloudData(_userId: string) {
  const id = await cloudUserId();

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

/**
 * Reads the cloud copy and merges it with the local copy. The write only goes
 * through if nobody saved in between (a version check); otherwise it reads and
 * merges again, so a save from another device made a moment ago is merged in
 * instead of being overwritten.
 */
export async function saveCloudDataMerged<T>(
  _userId: string,
  local: T,
  merge: (local: T, cloud: unknown) => T
): Promise<{ bytes: number; merged: T }> {
  const id = await cloudUserId();

  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: row, error } = await supabase
      .from("ledgers")
      .select("data, version")
      .eq("user_id", id)
      .maybeSingle();

    if (error) throw new Error(error.message);

    // If the cloud copy cannot be read, this throws and nothing is overwritten.
    const merged = row ? merge(local, await readStoredLedger(row.data)) : local;

    const { stored, bytes } = await prepareForCloud(merged);

    // Nothing new to upload: the merged copy is byte-for-byte what the cloud
    // already holds. Skip the write so the version is not bumped for no reason.
    // Keys are compared in sorted order, because Postgres jsonb does not keep
    // the order they were written in. The round trip through JSON drops
    // undefined values, as the database would.
    if (row && sameContent(stored, row.data)) {
      return { bytes, merged };
    }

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
      if (updated && updated.length > 0) return { bytes, merged };
    } else {
      const { error: insertError } = await supabase
        .from("ledgers")
        .insert({ user_id: id, data: stored });

      if (!insertError) return { bytes, merged };

      // 23505: another save created the row first. Read it and merge again.
      if (insertError.code !== "23505") throw new Error(insertError.message);
    }
  }

  throw new Error("Cloud sync is busy right now. Please try again.");
}

/**
 * Replaces the cloud ledger with `stored`, whatever is there now. The write is
 * version-checked, so two saves at once cannot overwrite each other unseen.
 */
export async function writeLedger(id: string, stored: unknown): Promise<void> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: row, error } = await supabase
      .from("ledgers")
      .select("version")
      .eq("user_id", id)
      .maybeSingle();

    if (error) throw new Error(error.message);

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
      if (updated && updated.length > 0) return;
    } else {
      const { error: insertError } = await supabase
        .from("ledgers")
        .insert({ user_id: id, data: stored });

      if (!insertError) return;

      // 23505: another save created the row first. Try again.
      if (insertError.code !== "23505") throw new Error(insertError.message);
    }
  }

  throw new Error("Cloud sync is busy right now. Please try again.");
}
