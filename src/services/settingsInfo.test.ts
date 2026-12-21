import { describe, expect, it } from "vitest";
import { describeCloudStatus, describeLastBackup } from "./settingsInfo";

const NOW = new Date("2026-11-20T12:00:00Z").getTime();
const DAY = 24 * 60 * 60 * 1000;

describe("describeLastBackup", () => {
  it("says so when no manual backup was ever saved", () => {
    expect(describeLastBackup(null, NOW)).toEqual({
      text: "No manual backup saved yet",
      tone: "none"
    });
  });

  it("treats a missing or invalid time as no backup", () => {
    expect(describeLastBackup(Number.NaN, NOW).tone).toBe("none");
  });

  it("reports a backup made earlier today", () => {
    expect(describeLastBackup(NOW - 3 * 60 * 60 * 1000, NOW)).toEqual({
      text: "Saved today",
      tone: "good"
    });
  });

  it("reports yesterday", () => {
    expect(describeLastBackup(NOW - DAY, NOW).text).toBe("Saved yesterday");
  });

  it("reports the number of days for older backups", () => {
    expect(describeLastBackup(NOW - 12 * DAY, NOW)).toEqual({
      text: "Saved 12 days ago",
      tone: "good"
    });
  });

  it("warns once the backup is as old as the limit", () => {
    expect(describeLastBackup(NOW - 29 * DAY, NOW, 30).tone).toBe("good");
    expect(describeLastBackup(NOW - 30 * DAY, NOW, 30).tone).toBe("warn");
  });

  it("does not show a negative age when the clock is behind the backup", () => {
    expect(describeLastBackup(NOW + 5 * DAY, NOW).text).toBe("Saved today");
  });
});

describe("describeCloudStatus", () => {
  const base = { signedIn: true, loading: false, failed: false, hasBackup: false };

  it("never claims cloud protection for a guest", () => {
    expect(describeCloudStatus({ ...base, signedIn: false, hasBackup: true })).toBe(
      "guest"
    );
  });

  it("does not report a failed load as having no backups", () => {
    expect(describeCloudStatus({ ...base, failed: true })).toBe("unknown");
  });

  it("keeps a known backup when a later refresh fails", () => {
    expect(describeCloudStatus({ ...base, failed: true, hasBackup: true })).toBe(
      "protected"
    );
  });

  it("separates checking from no backup", () => {
    expect(describeCloudStatus({ ...base, loading: true })).toBe("checking");
    expect(describeCloudStatus(base)).toBe("none");
  });
});
