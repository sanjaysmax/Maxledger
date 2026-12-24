// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buttonNamed, click, render, unmountAll } from "../../testing/render";
import BackupManager from "./BackupManager";
import type { AppData } from "../../types";

const cloud = vi.hoisted(() => ({
  auth: { currentUser: null as null | { uid: string } },
  getCloudBackups: vi.fn(),
  createCloudBackup: vi.fn(),
  getCloudBackupData: vi.fn(),
  restoreCloudBackup: vi.fn()
}));
const confirmAction = vi.hoisted(() => vi.fn());
const recordBackup = vi.hoisted(() => vi.fn());

vi.mock("../../services/cloud/supabase", () => cloud);
vi.mock("../../services/ui/confirm", () => ({ confirmAction }));
vi.mock("../../services/saving/backupReminder", () => ({ recordBackup }));

const data: AppData = {
  transactions: [],
  pendingPayments: [],
  categories: [],
  accounts: [],
  budgets: []
};

const settle = () => act(async () => new Promise(done => setTimeout(done, 0)));

async function open(onRestore = vi.fn()) {
  render(<BackupManager currentData={data} onRestore={onRestore} />);
  await settle();
  return onRestore;
}

const restoreButton = () => document.querySelector(".backup-restore-button");
const shown = () => document.body.textContent ?? "";

beforeEach(() => {
  cloud.auth.currentUser = { uid: "u1" };
  cloud.getCloudBackups.mockResolvedValue([
    { id: "b1", createdAt: "2026-12-01T10:00:00Z", kind: "manual" }
  ]);
  cloud.getCloudBackupData.mockResolvedValue(data);
  cloud.restoreCloudBackup.mockResolvedValue(data);
  cloud.createCloudBackup.mockResolvedValue(undefined);
  confirmAction.mockResolvedValue(true);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  unmountAll();
  vi.resetAllMocks();
});

describe("BackupManager", () => {
  it("does not ask the cloud for anything as a guest", async () => {
    cloud.auth.currentUser = null;
    await open();

    expect(cloud.getCloudBackups).not.toHaveBeenCalled();
    expect(shown()).toContain("Cloud backup is off in guest mode");
  });

  it("lists cloud backups and counts a manual one for the reminder", async () => {
    await open();

    expect(cloud.getCloudBackups).toHaveBeenCalledWith("u1");
    expect(restoreButton()).not.toBeNull();
    expect(recordBackup).toHaveBeenCalledWith(Date.parse("2026-12-01T10:00:00Z"));
  });

  it("says when the list could not be loaded", async () => {
    cloud.getCloudBackups.mockRejectedValue(new Error("offline"));
    await open();

    expect(shown()).toContain("Could not load cloud backups");
    expect(shown()).toContain("History unavailable");
  });

  it("makes a manual backup and reloads the list", async () => {
    await open();
    await click(buttonNamed("Create manual backup"));
    await settle();

    expect(cloud.createCloudBackup).toHaveBeenCalledWith("u1", data);
    expect(cloud.getCloudBackups).toHaveBeenCalledTimes(2);
    expect(shown()).toContain("safely stored");
  });

  it("restores only after the person confirms", async () => {
    const onRestore = await open();
    await click(restoreButton());
    await settle();

    expect(cloud.restoreCloudBackup).toHaveBeenCalledWith("u1", "b1", data);
    expect(onRestore).toHaveBeenCalledWith(data);
    expect(shown()).toContain("Backup restored successfully.");
  });

  it("changes nothing when the restore is cancelled", async () => {
    confirmAction.mockResolvedValue(false);
    const onRestore = await open();
    await click(restoreButton());
    await settle();

    expect(cloud.restoreCloudBackup).not.toHaveBeenCalled();
    expect(onRestore).not.toHaveBeenCalled();
  });

  it("refuses a damaged backup before asking to confirm", async () => {
    cloud.getCloudBackupData.mockResolvedValue("nonsense");
    await open();
    await click(restoreButton());
    await settle();

    expect(confirmAction).not.toHaveBeenCalled();
    expect(shown()).toContain("This backup can't be restored.");
  });

  it("reports a failed restore and leaves the data alone", async () => {
    cloud.restoreCloudBackup.mockRejectedValue(new Error("Server said no"));
    const onRestore = await open();
    await click(restoreButton());
    await settle();

    expect(onRestore).not.toHaveBeenCalled();
    expect(shown()).toContain("Restore failed. Server said no");
  });
});
