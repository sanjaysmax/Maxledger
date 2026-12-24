import { beforeEach, describe, expect, it, vi } from "vitest";

type Reply = { data?: unknown; error?: { code?: string; message: string } | null };

const { script, log } = vi.hoisted(() => ({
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
        eq: (column: string, value: string) => {
          log.push(`eq:${column}=${value}`);
          return builder;
        },
        order: () => builder,
        limit: () => builder,
        in: () => builder,
        insert: (value: { kind: string }) => {
          log.push(`insert:${value.kind}`);
          return builder;
        },
        delete: () => {
          log.push("delete");
          return builder;
        },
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

import { createAutomaticCloudBackup, createCloudBackup } from "./supabase";

const HOUR = 60 * 60 * 1000;
const ledger = { transactions: [], note: "now" };
const hoursAgo = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();

describe("automatic cloud backups", () => {
  beforeEach(() => {
    script.length = 0;
    log.length = 0;
  });

  it("skips the backup when the newest automatic one is under 12 hours old", async () => {
    script.push({ data: [{ created_at: hoursAgo(1) }] });

    const made = await createAutomaticCloudBackup("u1", ledger);

    expect(made).toBe(false);
    expect(log.some(entry => entry.startsWith("insert"))).toBe(false);
    expect(log).toContain("eq:kind=automatic");
  });

  it("takes a backup when the newest automatic one is over 12 hours old", async () => {
    script.push(
      { data: [{ created_at: hoursAgo(13) }] }, // newest automatic backup
      { data: [] }, // newest backup of any kind, nothing to compare with
      { data: null } // the insert
    );

    const made = await createAutomaticCloudBackup("u1", ledger);

    expect(made).toBe(true);
    expect(log).toContain("insert:automatic");
  });

  it("takes a backup when there is no automatic backup yet", async () => {
    script.push({ data: [] }, { data: [] }, { data: null });

    expect(await createAutomaticCloudBackup("u1", ledger)).toBe(true);
    expect(log).toContain("insert:automatic");
  });

  it("does not trim old backups itself, the database keeps the newest 5", async () => {
    script.push({ data: [] }, { data: [] }, { data: null });

    await createAutomaticCloudBackup("u1", ledger);

    // Newest automatic backup, newest backup of any kind, insert. Nothing after.
    expect(log).toEqual([
      "eq:user_id=u1",
      "eq:kind=automatic",
      "eq:user_id=u1",
      "insert:automatic"
    ]);
  });

  it("a manual backup does not trim old backups itself either", async () => {
    script.push({ data: null });

    await createCloudBackup("u1", ledger);

    expect(log).toEqual(["insert:manual"]);
  });
});

describe("pre-restore backups", () => {
  beforeEach(() => {
    script.length = 0;
    log.length = 0;
  });

  it("saves the copy taken before a restore as its own kind", async () => {
    script.push({ data: null });

    await createCloudBackup("u1", ledger, "pre_restore");

    expect(log).toEqual(["insert:pre_restore"]);
  });

  it("falls back to manual when the database does not know the new kind yet", async () => {
    script.push({ error: { code: "23514", message: "check violation" } }, { data: null });

    await createCloudBackup("u1", ledger, "pre_restore");

    expect(log).toEqual(["insert:pre_restore", "insert:manual"]);
  });

  it("does not hide other insert errors", async () => {
    script.push({ error: { code: "XX000", message: "boom" } });

    await expect(createCloudBackup("u1", ledger, "pre_restore")).rejects.toThrow("boom");
    expect(log).toEqual(["insert:pre_restore"]);
  });

  it("keeps the default kind as manual", async () => {
    script.push({ data: null });

    await createCloudBackup("u1", ledger);

    expect(log).toEqual(["insert:manual"]);
  });
});
