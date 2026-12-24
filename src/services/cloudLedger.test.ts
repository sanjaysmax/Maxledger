import { beforeEach, describe, expect, it, vi } from "vitest";

type Reply = { data?: unknown; error?: { code?: string; message: string } | null };

const { script, log } = vi.hoisted(() => ({
  script: [] as Reply[],
  log: [] as unknown[][]
}));

vi.mock("./supabaseClient", () => {
  const builder: Record<string, unknown> = {
    then: (resolve: (r: Reply) => unknown, reject: (e: unknown) => unknown) =>
      Promise.resolve()
        .then(() => {
          const reply = script.shift();
          if (!reply) throw new Error("test script ran out of replies");
          return { data: null, error: null, ...reply };
        })
        .then(resolve, reject)
  };
  for (const name of ["select", "eq", "update", "insert", "maybeSingle"]) {
    builder[name] = (...args: unknown[]) => {
      log.push([name, ...args]);
      return builder;
    };
  }
  return { supabase: { from: () => builder } };
});
vi.mock("./cloudAuth", () => ({ cloudUserId: async () => "u1" }));

import { writeLedger } from "./cloudLedger";

const calls = (name: string) => log.filter(call => call[0] === name);
const fail = (message: string, code?: string) => ({ error: { message, code } });

describe("writeLedger (replaces the cloud copy during a restore)", () => {
  beforeEach(() => {
    script.length = 0;
    log.length = 0;
  });

  it("writes over the version it read, without downloading the ledger", async () => {
    script.push({ data: { version: 4 } }, { data: [{ version: 5 }] });

    await writeLedger("u1", { a: 1 });

    expect(calls("select")[0]).toEqual(["select", "version"]);
    expect(calls("update")[0][1]).toMatchObject({ data: { a: 1 }, version: 5 });
    expect(calls("eq")).toContainEqual(["eq", "version", 4]);
  });

  it("tries again when another save got in first", async () => {
    script.push(
      { data: { version: 1 } },
      { data: [] },
      { data: { version: 2 } },
      { data: [{ version: 3 }] }
    );

    await writeLedger("u1", {});

    expect(calls("update").map(c => (c[1] as { version: number }).version)).toEqual([
      2, 3
    ]);
  });

  it("creates the first row, and updates it if another phone created it", async () => {
    script.push(
      { data: null },
      fail("duplicate key", "23505"),
      { data: { version: 1 } },
      { data: [{ version: 2 }] }
    );

    await writeLedger("u1", { a: 1 });

    expect(calls("insert")).toEqual([["insert", { user_id: "u1", data: { a: 1 } }]]);
    expect(calls("update")).toHaveLength(1);
  });

  it.each([
    ["read", [fail("read broke")]],
    ["update", [{ data: { version: 1 } }, fail("update broke")]],
    ["insert", [{ data: null }, fail("insert broke")]]
  ])("reports a failed %s", async (step, replies) => {
    script.push(...replies);

    await expect(writeLedger("u1", {})).rejects.toThrow(`${step} broke`);
  });

  it("gives up after 5 tries", async () => {
    for (let i = 0; i < 5; i++) script.push({ data: { version: i } }, { data: [] });

    await expect(writeLedger("u1", {})).rejects.toThrow("busy");
  });
});
