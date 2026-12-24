import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../exports/files", () => ({ saveFileToDevice: vi.fn() }));
vi.mock("./backupReminder", () => ({ recordBackup: vi.fn() }));
vi.mock("../ui/toast", () => ({ showToast: vi.fn(), showError: vi.fn() }));

import { backupFileName } from "./backup";

describe("backupFileName", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("uses the date on the phone, not the UTC date (India, UTC+5:30)", () => {
    vi.useFakeTimers();
    // 20:00 UTC on 13 Dec is 01:30 on 14 Dec in India.
    vi.setSystemTime(new Date("2026-12-13T20:00:00Z"));
    vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(-330);

    expect(backupFileName()).toBe("MaxLedger-Backup-2026-12-14.json");
  });

  it("keeps the same date when the phone and UTC agree", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-13T12:00:00Z"));
    vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(0);

    expect(backupFileName()).toBe("MaxLedger-Backup-2026-12-13.json");
  });
});
