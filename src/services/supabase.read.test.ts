import { beforeEach, describe, expect, it, vi } from "vitest";

type Reply = { data?: unknown; error?: { code?: string; message: string } | null };

const { script, log, who } = vi.hoisted(() => ({
  script: [] as Array<{
    data?: unknown;
    error?: { code?: string; message: string } | null;
  }>,
  log: [] as string[],
  who: { session: { user: { id: "u1" } } as { user: { id: string } } | null }
}));

function next(): Reply {
  const reply = script.shift();
  if (!reply) throw new Error("test script ran out of replies");
  return { data: null, error: null, ...reply };
}

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => undefined } }
      }),
      getSession: async () => ({ data: { session: who.session } })
    },
    from: () => {
      const builder: Record<string, unknown> = {
        select: () => builder,
        eq: () => builder,
        update: (value: { version: number }) => {
          log.push(`update:${value.version}`);
          return builder;
        },
        insert: () => {
          log.push("insert");
          return builder;
        },
        maybeSingle: () => Promise.resolve(next()),
        then: (resolve: (r: Reply) => unknown, reject: (e: unknown) => unknown) =>
          Promise.resolve(next()).then(resolve, reject)
      };
      return builder;
    }
  })
}));

vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock("@capacitor/preferences", () => ({ Preferences: {} }));
vi.mock("@capacitor-firebase/authentication", () => ({ FirebaseAuthentication: {} }));

import { getCloudData, saveCloudDataMerged } from "./supabase";

const ledger = (note: string) => ({ transactions: [], note });
const keepLocal = (local: object) => local;

beforeEach(() => {
  script.length = 0;
  log.length = 0;
  who.session = { user: { id: "u1" } };
});

describe("getCloudData", () => {
  it("returns null when the account has no cloud copy yet", async () => {
    script.push({ data: null });

    await expect(getCloudData("u1")).resolves.toBeNull();
  });

  it("returns the stored ledger and the time it was saved", async () => {
    script.push({
      data: { data: ledger("B"), updated_at: "2026-12-18T10:00:00.000Z" }
    });

    await expect(getCloudData("u1")).resolves.toEqual({
      data: ledger("B"),
      updatedAt: "2026-12-18T10:00:00.000Z"
    });
  });

  it("throws the database message when the read fails", async () => {
    script.push({ error: { message: "network down" } });

    await expect(getCloudData("u1")).rejects.toThrow("network down");
  });

  it("refuses to read a copy saved by a newer app version", async () => {
    script.push({ data: { data: { dataVersion: 99 }, updated_at: "x" } });

    await expect(getCloudData("u1")).rejects.toThrow("newer version");
  });

  it("throws when nobody is signed in", async () => {
    who.session = null;

    await expect(getCloudData("u1")).rejects.toThrow("not signed in");
  });
});

describe("saveCloudDataMerged error paths", () => {
  it("inserts the first copy as it is, with no merge", async () => {
    script.push({ data: null }, { error: null });
    const merge = vi.fn(keepLocal);

    const result = await saveCloudDataMerged("u1", ledger("local"), merge);

    expect(merge).not.toHaveBeenCalled();
    expect(log).toEqual(["insert"]);
    expect(result.merged).toEqual(ledger("local"));
  });

  it("writes nothing when the cloud read fails", async () => {
    script.push({ error: { message: "network down" } });

    await expect(saveCloudDataMerged("u1", ledger("local"), keepLocal)).rejects.toThrow(
      "network down"
    );
    expect(log).toEqual([]);
  });

  it("does not overwrite a cloud copy it cannot read", async () => {
    script.push({ data: { data: { dataVersion: 99 }, version: 3 } });
    const merge = vi.fn(keepLocal);

    await expect(saveCloudDataMerged("u1", ledger("local"), merge)).rejects.toThrow(
      "newer version"
    );
    expect(merge).not.toHaveBeenCalled();
    expect(log).toEqual([]);
  });

  it("stops at once when the update itself fails", async () => {
    script.push(
      { data: { data: ledger("B"), version: 1 } },
      { error: { message: "permission denied" } }
    );

    await expect(saveCloudDataMerged("u1", ledger("local"), keepLocal)).rejects.toThrow(
      "permission denied"
    );
    expect(log).toEqual(["update:2"]);
  });

  it("stops at once on an insert error that is not a duplicate", async () => {
    script.push({ data: null }, { error: { code: "42501", message: "row denied" } });

    await expect(saveCloudDataMerged("u1", ledger("local"), keepLocal)).rejects.toThrow(
      "row denied"
    );
    expect(log).toEqual(["insert"]);
  });

  it("throws when nobody is signed in", async () => {
    who.session = null;

    await expect(saveCloudDataMerged("u1", ledger("local"), keepLocal)).rejects.toThrow(
      "not signed in"
    );
    expect(log).toEqual([]);
  });
});
