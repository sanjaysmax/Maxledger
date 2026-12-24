// @vitest-environment jsdom
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AppLockSettings from "../../components/settings/AppLockSettings";
import BackupManager from "../../components/settings/BackupManager";
import CrashReportSettings from "../../components/settings/CrashReportSettings";
import PaymentReminderSettings from "../../components/settings/PaymentReminderSettings";
import { getAppLockInfo } from "../security/appLock";
import type { AppData } from "../../types";

const cloud = vi.hoisted(() => ({
  createCloudBackup: vi.fn(),
  getCloudBackups: vi.fn(),
  getCloudBackupData: vi.fn(),
  restoreCloudBackup: vi.fn()
}));
const reminders = vi.hoisted(() => ({
  enablePaymentReminders: vi.fn(),
  disablePaymentReminders: vi.fn()
}));
const crash = vi.hoisted(() => ({ setCrashReportingEnabled: vi.fn() }));
const confirm = vi.hoisted(() => ({ confirmAction: vi.fn() }));

vi.mock("../cloud/supabase", () => ({
  auth: { currentUser: { uid: "u1" } },
  ...cloud
}));
vi.mock("../reminders/paymentReminders", () => ({
  ...reminders,
  paymentRemindersAvailable: () => true,
  isPaymentRemindersEnabled: () => Promise.resolve(false)
}));
vi.mock("./crashReporting", () => ({
  ...crash,
  crashReportingAvailable: () => true,
  isCrashReportingEnabled: () => Promise.resolve(true)
}));
vi.mock("../ui/confirm", () => confirm);
vi.mock("../security/biometric", () => ({
  authenticateBiometric: vi.fn(),
  isBiometricAvailable: () => Promise.resolve(false)
}));

const data: AppData = {
  transactions: [],
  pendingPayments: [],
  categories: [],
  accounts: [],
  budgets: []
} as unknown as AppData;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.clearAllMocks();
  localStorage.clear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const settle = () => act(() => new Promise<void>(done => setTimeout(done, 20)));

async function show(view: ReactElement) {
  act(() => root.render(view));
  await settle();
}

function button(name: string): HTMLButtonElement {
  const found = [...host.querySelectorAll("button")].find(
    item => item.textContent?.trim() === name
  );
  if (!found) throw new Error(`No button "${name}"`);
  return found;
}

async function tap(element: HTMLElement) {
  act(() => element.click());
  await settle();
}

const toggle = () => host.querySelector<HTMLButtonElement>('[role="switch"]')!;

function type(index: number, value: string) {
  const input = host.querySelectorAll("input")[index];
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("reminder and crash report switches", () => {
  const view = () => createElement(PaymentReminderSettings, { payments: [] });

  it("turns a reminder on", async () => {
    reminders.enablePaymentReminders.mockResolvedValue("enabled");
    await show(view());
    await tap(toggle());
    expect(toggle().getAttribute("aria-checked")).toBe("true");
  });

  it("says so when a reminder cannot be changed", async () => {
    reminders.enablePaymentReminders.mockRejectedValue(new Error("boom"));
    await show(view());
    await tap(toggle());
    expect(toggle().getAttribute("aria-checked")).toBe("false");
    expect(host.textContent).toContain("Could not change this reminder.");
  });

  it("puts the crash report switch back when saving fails", async () => {
    crash.setCrashReportingEnabled.mockRejectedValue(new Error("boom"));
    await show(createElement(CrashReportSettings));
    await tap(toggle());
    expect(toggle().getAttribute("aria-checked")).toBe("true");
    expect(host.textContent).toContain("Could not save this setting.");
  });
});

describe("app lock, using the real lock storage", () => {
  it("sets a PIN, refuses a wrong one, then turns off with the right one", async () => {
    await show(createElement(AppLockSettings));

    await tap(button("Set a PIN"));
    type(0, "1234");
    type(1, "9999");
    await tap(button("Save PIN"));
    expect(host.textContent).toContain("The two PINs do not match.");

    type(1, "1234");
    await tap(button("Save PIN"));
    await vi.waitFor(async () => expect((await getAppLockInfo()).hasPin).toBe(true));
    await settle();

    await tap(button("Turn off"));
    type(0, "0000");
    await tap(button("Turn off lock"));
    await vi.waitFor(() => expect(host.textContent).toContain("Current PIN is wrong."));
    expect((await getAppLockInfo()).hasPin).toBe(true);

    type(0, "1234");
    await tap(button("Turn off lock"));
    await vi.waitFor(async () => expect((await getAppLockInfo()).hasPin).toBe(false));
  });
});

describe("cloud backup and restore", () => {
  const onRestore = vi.fn();
  const view = () => createElement(BackupManager, { currentData: data, onRestore });
  const listed = [{ id: "b1", createdAt: "2026-12-01T10:00:00Z", kind: "manual" }];
  const restoreButton = () =>
    host.querySelector<HTMLButtonElement>(".backup-restore-button")!;

  beforeEach(() => {
    cloud.getCloudBackups.mockResolvedValue(listed);
    cloud.getCloudBackupData.mockResolvedValue(data);
    cloud.restoreCloudBackup.mockResolvedValue(data);
  });

  it("keeps the success message after the history reloads", async () => {
    await show(view());
    await tap(button("Create manual backup"));
    expect(cloud.createCloudBackup).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain("safely stored in the cloud");
  });

  it("restores only after the person confirms", async () => {
    confirm.confirmAction.mockResolvedValue(false);
    await show(view());
    await tap(restoreButton());
    expect(cloud.restoreCloudBackup).not.toHaveBeenCalled();

    confirm.confirmAction.mockResolvedValue(true);
    await tap(restoreButton());
    expect(cloud.restoreCloudBackup).toHaveBeenCalledWith("u1", "b1", data);
    expect(onRestore).toHaveBeenCalledWith(data);
    expect(host.textContent).toContain("Backup restored successfully.");
  });

  it("never restores a damaged backup", async () => {
    cloud.getCloudBackupData.mockResolvedValue({ transactions: "broken" });
    await show(view());
    await tap(restoreButton());
    expect(confirm.confirmAction).not.toHaveBeenCalled();
    expect(cloud.restoreCloudBackup).not.toHaveBeenCalled();
    expect(host.textContent).toContain("This backup can't be restored.");
  });

  it("does not call a failed history load empty", async () => {
    cloud.getCloudBackups.mockRejectedValue(new Error("offline"));
    await show(view());
    expect(host.textContent).toContain("History unavailable");
    expect(host.textContent).not.toContain("No backups yet");
  });
});
