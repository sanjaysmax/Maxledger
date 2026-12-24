import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
type Failure = { message: string } | null;

/**
 * A small in-memory stand-in for the two tables the cloud code uses. Unlike a
 * scripted client, it keeps rows, so a test can see what was really written
 * and what was left alone.
 */
const { db } = vi.hoisted(() => ({
  db: {
    tables: { ledgers: [] as Row[], ledger_backups: [] as Row[] },
    writes: [] as string[],
    failInsertOn: null as string | null,
    beforeUpdate: null as (() => void) | null,
    counter: 0
  }
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => undefined } }
      }),
      getSession: async () => ({ data: { session: { user: { id: "u1" } } } })
    },
    from: (table: "ledgers" | "ledger_backups") => {
      let op: "select" | "insert" | "update" | "delete" = "select";
      let payload: Row = {};
      let single = false;
      let max = Infinity;
      let newestFirst = false;
      const filters: Array<[string, unknown]> = [];

      const matches = (row: Row) => filters.every(([key, value]) => row[key] === value);

      const run = (): { data: unknown; error: Failure } => {
        const rows = db.tables[table];

        if (op === "insert") {
          if (db.failInsertOn === table) {
            return { data: null, error: { message: "insert failed" } };
          }

          db.counter += 1;
          db.writes.push(`insert:${table}`);
          rows.push({
            id: `${table}-${db.counter}`,
            user_id: "u1",
            version: 1,
            created_at: new Date(Date.now() + db.counter).toISOString(),
            ...payload
          });
          return { data: null, error: null };
        }

        if (op === "update") {
          // Stands in for another phone saving between the read and this write.
          db.beforeUpdate?.();
          db.beforeUpdate = null;

          const hit = rows.filter(matches);

          hit.forEach(row => Object.assign(row, payload));
          if (hit.length > 0) db.writes.push(`update:${table}`);
          return { data: hit, error: null };
        }

        if (op === "delete") {
          db.tables[table] = rows.filter(row => !matches(row));
          db.writes.push(`delete:${table}`);
          return { data: null, error: null };
        }

        let found = rows.filter(matches);

        if (newestFirst) {
          found = [...found].sort((a, b) =>
            String(b.created_at).localeCompare(String(a.created_at))
          );
        }

        found = found.slice(0, max);

        return { data: single ? (found[0] ?? null) : found, error: null };
      };

      const builder: Record<string, unknown> = {
        select: () => builder,
        eq: (key: string, value: unknown) => {
          filters.push([key, value]);
          return builder;
        },
        order: (_column: string, options?: { ascending?: boolean }) => {
          newestFirst = options?.ascending === false;
          return builder;
        },
        limit: (count: number) => {
          max = count;
          return builder;
        },
        in: () => builder,
        maybeSingle: () => {
          single = true;
          return builder;
        },
        insert: (value: Row) => {
          op = "insert";
          payload = value;
          return builder;
        },
        update: (value: Row) => {
          op = "update";
          payload = value;
          return builder;
        },
        delete: () => {
          op = "delete";
          return builder;
        },
        then: (resolve: (r: unknown) => unknown, reject: (e: unknown) => unknown) =>
          Promise.resolve(run()).then(resolve, reject)
      };

      return builder;
    }
  })
}));

vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock("@capacitor/preferences", () => ({ Preferences: {} }));
vi.mock("@capacitor-firebase/authentication", () => ({ FirebaseAuthentication: {} }));

import {
  createAutomaticCloudBackup,
  createCloudBackup,
  getCloudBackupData,
  getCloudBackups,
  restoreCloudBackup
} from "./supabase";
import { decodeLedger, encodeLedger } from "../data/ledgerFormat";
import type { AppData } from "../../types";
import { readStoredLedger } from "./cloudStored";

const tx = (id: string, amount: number) => ({
  id,
  title: "Wedding shoot",
  type: "income",
  amount,
  category: "Event Work",
  date: "2026-11-02",
  createdAt: 1,
  updatedAt: 1
});

const ledgerOf = (id: string, amount: number) => ({
  transactions: [tx(id, amount)],
  pendingPayments: [],
  categories: [],
  accounts: []
});

const CURRENT = ledgerOf("current", 500);
const OLD = ledgerOf("restored", 12000);
// What the phone holds when it has nothing waiting to upload.
const ON_PHONE = CURRENT as unknown as AppData;

const rowsOf = (table: "ledgers" | "ledger_backups") => db.tables[table];
const transactionIds = (stored: unknown) =>
  (
    (decodeLedger(stored) as { transactions: Array<{ id: string }> }).transactions ?? []
  ).map(item => item.id);

/** A backup made through the real code, so its stored form is the real one. */
async function seedBackup(data: unknown): Promise<string> {
  await createCloudBackup("u1", data);
  const rows = rowsOf("ledger_backups");

  return String(rows[rows.length - 1].id);
}

function seedCurrentLedger(data: unknown) {
  rowsOf("ledgers").push({ user_id: "u1", version: 3, data: encodeLedger(data) });
}

beforeEach(() => {
  db.tables.ledgers = [];
  db.tables.ledger_backups = [];
  db.writes = [];
  db.failInsertOn = null;
  db.beforeUpdate = null;
  db.counter = 0;
});

describe("restoreCloudBackup", () => {
  it("saves a safety backup of the live ledger first, then replaces it", async () => {
    seedCurrentLedger(CURRENT);
    const backupId = await seedBackup(OLD);
    db.writes = [];

    const restored = (await restoreCloudBackup("u1", backupId, ON_PHONE)) as {
      transactions: Array<{ id: string }>;
      restoreEpoch: number;
    };

    expect(restored.transactions.map(item => item.id)).toEqual(["restored"]);
    expect(typeof restored.restoreEpoch).toBe("number");

    // The safety backup is written before the live ledger is touched.
    expect(db.writes).toEqual(["insert:ledger_backups", "update:ledgers"]);

    const live = rowsOf("ledgers")[0];
    expect(transactionIds(live.data)).toEqual(["restored"]);
    expect(live.version).toBe(4);

    // It has its own kind, so repeated restores cannot push out manual backups.
    const safety = rowsOf("ledger_backups")[1];
    expect(safety.kind).toBe("pre_restore");
  });

  it("tries again when another phone saves during the restore", async () => {
    seedCurrentLedger(CURRENT);
    const backupId = await seedBackup(OLD);
    db.beforeUpdate = () => {
      rowsOf("ledgers")[0].version = 9;
    };

    await restoreCloudBackup("u1", backupId, ON_PHONE);

    // Written on top of the newer version, not on the one first read.
    expect(rowsOf("ledgers")[0].version).toBe(10);
    expect(transactionIds(rowsOf("ledgers")[0].data)).toEqual(["restored"]);
  });

  it("ignores a far-ahead marker already in the cloud and stamps the phone time", async () => {
    const farFuture = Date.now() + 90 * 24 * 60 * 60 * 1000;

    seedCurrentLedger({ ...CURRENT, restoreEpoch: farFuture });
    const backupId = await seedBackup(OLD);

    const restored = (await restoreCloudBackup("u1", backupId, ON_PHONE)) as {
      restoreEpoch: number;
    };

    expect(restored.restoreEpoch).toBeLessThan(farFuture);
    expect(restored.restoreEpoch).toBeGreaterThan(Date.now() - 60_000);
  });

  it("works for an account that has no live ledger yet", async () => {
    const backupId = await seedBackup(OLD);
    db.writes = [];

    await restoreCloudBackup("u1", backupId, ON_PHONE);

    expect(db.writes).toEqual(["insert:ledger_backups", "insert:ledgers"]);
    expect(transactionIds(rowsOf("ledgers")[0].data)).toEqual(["restored"]);
  });

  it("refuses a damaged backup and leaves the live ledger untouched", async () => {
    seedCurrentLedger(CURRENT);
    // No required lists, so it can never be a usable ledger.
    const backupId = await seedBackup({ transactions: [] });
    const before = JSON.stringify(rowsOf("ledgers"));
    db.writes = [];

    await expect(restoreCloudBackup("u1", backupId, ON_PHONE)).rejects.toThrow(
      /incomplete/
    );

    expect(db.writes).toEqual([]);
    expect(JSON.stringify(rowsOf("ledgers"))).toBe(before);
  });

  it("refuses an unknown backup and writes nothing", async () => {
    seedCurrentLedger(CURRENT);

    await expect(restoreCloudBackup("u1", "nope", ON_PHONE)).rejects.toThrow(
      "Backup not found."
    );

    expect(db.writes).toEqual([]);
  });

  it("cannot restore a backup that belongs to another account", async () => {
    seedCurrentLedger(CURRENT);
    const backupId = await seedBackup(OLD);
    rowsOf("ledger_backups")[0].user_id = "someone-else";
    db.writes = [];

    await expect(restoreCloudBackup("u1", backupId, ON_PHONE)).rejects.toThrow(
      "Backup not found."
    );

    expect(db.writes).toEqual([]);
  });

  it("refuses a backup with no data", async () => {
    seedCurrentLedger(CURRENT);
    rowsOf("ledger_backups").push({
      id: "empty",
      user_id: "u1",
      kind: "manual",
      data: null
    });

    await expect(restoreCloudBackup("u1", "empty", ON_PHONE)).rejects.toThrow(
      "Backup data is empty."
    );

    expect(db.writes).toEqual([]);
  });

  it("does not overwrite the live ledger if the safety backup cannot be saved", async () => {
    seedCurrentLedger(CURRENT);
    const backupId = await seedBackup(OLD);
    const before = JSON.stringify(rowsOf("ledgers"));
    db.writes = [];
    db.failInsertOn = "ledger_backups";

    await expect(restoreCloudBackup("u1", backupId, ON_PHONE)).rejects.toThrow(
      "insert failed"
    );

    expect(db.writes).toEqual([]);
    expect(JSON.stringify(rowsOf("ledgers"))).toBe(before);
  });

  // Backups are stored compressed, so they are read through the real reader.
  const safetyIds = () =>
    Promise.all(
      rowsOf("ledger_backups")
        .filter(row => row.kind === "pre_restore")
        .map(async row =>
          ((await readStoredLedger(row.data)) as typeof CURRENT).transactions
            .map(item => item.id)
            .sort()
        )
    );

  const PHONE = {
    ...CURRENT,
    transactions: [...CURRENT.transactions, tx("not-uploaded", 700)]
  } as unknown as AppData;

  it("keeps changes not yet uploaded in the safety backup", async () => {
    seedCurrentLedger(CURRENT);
    const backupId = await seedBackup(OLD);

    await restoreCloudBackup("u1", backupId, PHONE);

    expect(await safetyIds()).toEqual([["current", "not-uploaded"]]);
  });

  it("keeps both copies when a restore marker stops them being merged", async () => {
    seedCurrentLedger({ ...ledgerOf("cloud-side", 1), restoreEpoch: Date.now() });
    const backupId = await seedBackup(OLD);

    await restoreCloudBackup("u1", backupId, PHONE);

    expect(await safetyIds()).toEqual([["cloud-side"], ["current", "not-uploaded"]]);
  });

  it("keeps the phone data when there is no live ledger yet", async () => {
    const backupId = await seedBackup(OLD);

    await restoreCloudBackup("u1", backupId, PHONE);

    expect(await safetyIds()).toEqual([["current", "not-uploaded"]]);
  });
});

describe("createAutomaticCloudBackup compares with the newest backup", () => {
  it("takes no backup when nothing changed since the newest one", async () => {
    await seedBackup(CURRENT);
    db.writes = [];

    expect(await createAutomaticCloudBackup("u1", CURRENT)).toBe(false);
    expect(db.writes).toEqual([]);
  });

  it("takes a backup when the ledger changed", async () => {
    await seedBackup(CURRENT);
    db.writes = [];

    expect(await createAutomaticCloudBackup("u1", OLD)).toBe(true);
    expect(db.writes).toEqual(["insert:ledger_backups"]);

    const newest = rowsOf("ledger_backups")[1];
    expect(newest.kind).toBe("automatic");
  });
});

describe("the backup list", () => {
  it("lists only id, date and kind, newest first, without unpacking any ledger", async () => {
    const first = await seedBackup(CURRENT);
    const second = await seedBackup(OLD);

    const list = await getCloudBackups("u1");

    expect(list.map(item => item.id)).toEqual([second, first]);
    expect(Object.keys(list[0]).sort()).toEqual(["createdAt", "id", "kind"]);
  });

  it("shows a damaged backup in the list, so it can be seen and judged", async () => {
    rowsOf("ledger_backups").push({
      id: "broken",
      user_id: "u1",
      kind: "automatic",
      created_at: new Date().toISOString(),
      data: { dataVersion: 99 }
    });

    const list = await getCloudBackups("u1");

    expect(list.map(item => item.id)).toEqual(["broken"]);
  });

  it("does not list another account's backups", async () => {
    await seedBackup(CURRENT);
    rowsOf("ledger_backups")[0].user_id = "someone-else";

    expect(await getCloudBackups("u1")).toEqual([]);
  });

  it("loads one backup's ledger only when asked", async () => {
    const id = await seedBackup(OLD);

    const data = (await getCloudBackupData("u1", id)) as {
      transactions: Array<{ id: string }>;
    };

    expect(data.transactions.map(item => item.id)).toEqual(["restored"]);
  });

  it("reports a missing, empty or foreign backup", async () => {
    await expect(getCloudBackupData("u1", "nope")).rejects.toThrow("Backup not found.");

    rowsOf("ledger_backups").push({
      id: "empty",
      user_id: "u1",
      kind: "manual",
      data: null
    });
    await expect(getCloudBackupData("u1", "empty")).rejects.toThrow(
      "Backup data is empty."
    );

    const id = await seedBackup(OLD);
    rowsOf("ledger_backups")[rowsOf("ledger_backups").length - 1].user_id =
      "someone-else";
    await expect(getCloudBackupData("u1", id)).rejects.toThrow("Backup not found.");
  });
});
