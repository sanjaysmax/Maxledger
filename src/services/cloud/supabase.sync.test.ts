import { beforeEach, describe, expect, it, vi } from "vitest";

type Reply = { data?: unknown; error?: { code?: string; message: string } | null };

const { script, log, sent, filters } = vi.hoisted(() => ({
  filters: [] as Array<[string, unknown]>,
  sent: [] as unknown[],
  script: [] as Array<{
    data?: unknown;
    error?: { code?: string; message: string } | null;
  }>,
  log: [] as string[]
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
      getSession: async () => ({ data: { session: { user: { id: "u1" } } } })
    },
    from: () => {
      const builder: Record<string, unknown> = {
        select: () => builder,
        eq: (column: string, value: unknown) => {
          filters.push([column, value]);
          return builder;
        },
        update: (value: { version: number; data?: unknown }) => {
          sent.push(value.data);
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

import { saveCloudDataMerged } from "./supabase";

const ledger = (note: string) => ({ transactions: [], note });

describe("saveCloudDataMerged when another phone saves at the same time", () => {
  beforeEach(() => {
    script.length = 0;
    log.length = 0;
    sent.length = 0;
  });

  it("reads and merges again when the version check fails", async () => {
    script.push(
      { data: { data: ledger("A"), version: 1 } },
      { data: [] }, // update matched no row: someone saved first
      { data: { data: ledger("B"), version: 2 } },
      { data: [{ version: 3 }] }
    );

    const merge = vi.fn((local: object, cloud: unknown) => ({ ...local, seen: cloud }));

    const result = await saveCloudDataMerged("u1", ledger("local"), merge);

    expect(merge).toHaveBeenCalledTimes(2);
    expect(merge.mock.calls[1][1]).toMatchObject({ note: "B" });
    expect(log).toEqual(["update:2", "update:3"]);
    expect(result.merged).toMatchObject({ seen: { note: "B" } });
  });

  it("only writes over the version it read", async () => {
    filters.length = 0;
    script.push(
      { data: { data: ledger("old"), version: 7 } },
      { data: [{ version: 8 }] }
    );

    await saveCloudDataMerged("u1", ledger("new"), (l: object) => l);

    expect(filters).toContainEqual(["version", 7]);
  });

  it("skips the write when the merged copy equals the cloud copy", async () => {
    // First save: capture exactly what gets stored in the cloud.
    script.push(
      { data: { data: ledger("old"), version: 1 } },
      { data: [{ version: 2 }] }
    );
    await saveCloudDataMerged("u1", ledger("same"), (l: object) => l);
    const stored = sent[0];
    log.length = 0;

    // Second save of identical content: cloud already holds `stored`.
    script.push({ data: { data: stored, version: 2 } });
    await saveCloudDataMerged("u1", ledger("same"), (l: object) => l);

    expect(log).toEqual([]);
  });

  it("skips the write when the cloud copy only has its keys in another order (audit 022)", async () => {
    script.push(
      { data: { data: ledger("old"), version: 1 } },
      { data: [{ version: 2 }] }
    );
    await saveCloudDataMerged("u1", ledger("same"), (l: object) => l);
    const stored = sent[0] as Record<string, unknown>;
    log.length = 0;

    // Postgres jsonb does not keep key order: hand the same content back reversed.
    const reordered = Object.fromEntries(Object.entries(stored).reverse());
    script.push({ data: { data: reordered, version: 2 } });
    await saveCloudDataMerged("u1", ledger("same"), (l: object) => l);

    expect(log).toEqual([]);
  });

  it("still writes when the merged copy differs from the cloud copy", async () => {
    script.push(
      { data: { data: ledger("old"), version: 7 } },
      { data: [{ version: 8 }] }
    );

    await saveCloudDataMerged("u1", ledger("new"), (l: object) => l);

    expect(log).toEqual(["update:8"]);
  });

  it("merges instead of overwriting when another phone creates the first row", async () => {
    script.push(
      { data: null },
      { error: { code: "23505", message: "duplicate key" } },
      { data: { data: ledger("B"), version: 5 } },
      { data: [{ version: 6 }] }
    );

    const merge = vi.fn((local: object, cloud: unknown) => ({ ...local, seen: cloud }));

    await saveCloudDataMerged("u1", ledger("local"), merge);

    expect(merge).toHaveBeenCalledTimes(1);
    expect(merge.mock.calls[0][1]).toMatchObject({ note: "B" });
    expect(log).toEqual(["insert", "update:6"]);
  });

  it("gives up after 5 failed tries", async () => {
    for (let i = 0; i < 5; i++) {
      script.push({ data: { data: ledger("B"), version: i + 1 } }, { data: [] });
    }

    await expect(
      saveCloudDataMerged("u1", ledger("local"), (local: object) => local)
    ).rejects.toThrow("busy");
  });
});
