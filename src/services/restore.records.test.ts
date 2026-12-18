import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { describeBackup, validateAppData } from "./restore";

const NOW = new Date("2026-11-08T10:00:00Z").getTime();

const goodTransaction = {
  id: "t1",
  title: "Wedding shoot",
  amount: 12000,
  category: "Event Work",
  type: "income",
  date: "2026-11-02",
  createdAt: 111,
  updatedAt: 222
};

/** A backup with one good transaction, so a bad list never makes the whole file unreadable. */
function backupWith(extra: Record<string, unknown>) {
  return {
    transactions: [goodTransaction],
    pendingPayments: [],
    categories: [],
    accounts: [],
    ...extra
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("restoring UPI accounts", () => {
  it("keeps a good account and fills in what an old backup left out", () => {
    const result = validateAppData(
      backupWith({ accounts: [{ id: "a1", name: "Main" }] })
    );

    expect(result.data.accounts).toEqual([
      { id: "a1", name: "Main", upiId: "", isDefault: false }
    ]);
    expect(result.summary.accounts).toBe(1);
  });

  it("keeps the UPI id and the default flag when they are there", () => {
    const result = validateAppData(
      backupWith({
        accounts: [{ id: "a1", name: "Main", upiId: "asha@bank", isDefault: true }]
      })
    );

    expect(result.data.accounts).toEqual([
      { id: "a1", name: "Main", upiId: "asha@bank", isDefault: true }
    ]);
  });

  it("skips an account with no id or no name, and says so", () => {
    const result = validateAppData(
      backupWith({
        accounts: [{ name: "No id" }, { id: "a2" }, { id: "a3", name: "Good" }]
      })
    );

    expect(result.data.accounts.map(account => account.id)).toEqual(["a3"]);
    expect(result.skipped).toBe(2);
    expect(result.issues.join("\n")).toContain("Account");
  });
});

describe("restoring team members", () => {
  it("uses today's time for a member from an old backup that has no dates", () => {
    const result = validateAppData(
      backupWith({ teamMembers: [{ id: "m1", name: "Ravi" }] })
    );

    expect(result.data.teamMembers).toEqual([
      { id: "m1", name: "Ravi", createdAt: NOW, updatedAt: NOW }
    ]);
  });

  it("keeps the dates a member already has, and ignores a negative one", () => {
    const result = validateAppData(
      backupWith({
        teamMembers: [
          { id: "m1", name: "Ravi", createdAt: 1000, updatedAt: 2000 },
          { id: "m2", name: "Sita", createdAt: -5 }
        ]
      })
    );

    expect(result.data.teamMembers).toEqual([
      { id: "m1", name: "Ravi", createdAt: 1000, updatedAt: 2000 },
      { id: "m2", name: "Sita", createdAt: NOW, updatedAt: NOW }
    ]);
  });

  it("skips a member with a blank name or no id", () => {
    const result = validateAppData(
      backupWith({
        teamMembers: [
          { id: "m1", name: "   " },
          { name: "No id" },
          { id: "m3", name: "OK" }
        ]
      })
    );

    expect(result.data.teamMembers?.map(member => member.id)).toEqual(["m3"]);
    expect(result.skipped).toBe(2);
  });
});

describe("restoring event categories and clients", () => {
  it("trims a category name and cuts it at 40 characters", () => {
    const longName = "x".repeat(60);
    const result = validateAppData(
      backupWith({
        eventCategories: [
          { id: "e1", name: "  Wedding  " },
          { id: "e2", name: longName }
        ]
      })
    );

    expect(result.data.eventCategories?.map(item => item.name)).toEqual([
      "Wedding",
      "x".repeat(40)
    ]);
    expect(result.summary.eventCategories).toBe(2);
  });

  it("trims a client name and cuts it at 100 characters", () => {
    const result = validateAppData(
      backupWith({
        eventClients: [
          { id: "c1", name: "  Asha Rao " },
          { id: "c2", name: "y".repeat(150) }
        ]
      })
    );

    expect(result.data.eventClients?.map(item => item.name)).toEqual([
      "Asha Rao",
      "y".repeat(100)
    ]);
  });

  it("leaves both lists undefined when an old backup has none", () => {
    const result = validateAppData(backupWith({}));

    expect(result.data.eventCategories).toBeUndefined();
    expect(result.data.eventClients).toBeUndefined();
  });

  it("skips a category or client with a blank name or no id", () => {
    const result = validateAppData(
      backupWith({
        eventCategories: [{ id: "e1", name: " " }, { name: "No id" }],
        eventClients: [{ id: "c1", name: "" }, { name: "No id" }]
      })
    );

    expect(result.data.eventCategories).toEqual([]);
    expect(result.data.eventClients).toEqual([]);
    expect(result.skipped).toBe(4);
  });
});

describe("the restore preview", () => {
  it("lists events, team members, recurring entries and accounts when there are some", () => {
    const text = describeBackup({
      data: validateAppData(backupWith({})).data,
      summary: {
        transactions: 1,
        pendingPayments: 0,
        categories: 0,
        budgets: 0,
        accounts: 2,
        teamMembers: 1,
        eventCategories: 0,
        cashDistributions: 3,
        recurringEntries: 1
      },
      issues: [],
      skipped: 0
    });

    expect(text).toContain("• 3 events, 1 team member");
    expect(text).toContain("• 1 recurring entry");
    expect(text).toContain("• 2 UPI accounts");
  });

  it("leaves those lines out when the backup has none of them", () => {
    const text = describeBackup(validateAppData(backupWith({})));

    expect(text).not.toContain("event");
    expect(text).not.toContain("recurring");
    expect(text).not.toContain("UPI");
  });

  it("starts with the backup date when the file has a real one", () => {
    const backup = {
      ...validateAppData(backupWith({})),
      exportedAt: "2026-11-02T08:30:00Z"
    };

    expect(describeBackup(backup).startsWith("Backup from ")).toBe(true);
  });

  it("does not print a date when the file's date is not a real date", () => {
    const backup = { ...validateAppData(backupWith({})), exportedAt: "not a date" };

    expect(describeBackup(backup)).not.toContain("Backup from");
  });
});
