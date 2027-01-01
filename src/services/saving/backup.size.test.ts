import { describe, expect, it, vi } from "vitest";
import type { AppData } from "../../types";

const saved = vi.hoisted(() => ({ text: "" }));

vi.mock("../exports/files", () => ({
  saveFileToDevice: async (_name: string, body: { text: string }) => {
    saved.text = body.text;
  }
}));
vi.mock("./backupReminder", () => ({ recordBackup: vi.fn() }));
vi.mock("../ui/toast", () => ({ showToast: vi.fn() }));

import { readBackup } from "../data/restore";
import { exportBackup } from "./backup";

const data: AppData = {
  transactions: [],
  pendingPayments: [],
  categories: [],
  accounts: [],
  budgets: []
};

/** The saved backup, reported to restore as a file of `megabytes`. */
const asFile = (megabytes: number) =>
  ({ size: megabytes * 1024 * 1024, text: async () => saved.text }) as File;

describe("large backups", () => {
  it("saves the file without indentation", async () => {
    await exportBackup(data);

    expect(saved.text).not.toContain("\n");
  });

  it("restores a file over 25 MB", async () => {
    await exportBackup(data);

    await expect(readBackup(asFile(90))).resolves.toBeDefined();
  });

  it("still refuses a file over 100 MB", async () => {
    await exportBackup(data);

    await expect(readBackup(asFile(101))).rejects.toThrow(/too large/);
  });
});
