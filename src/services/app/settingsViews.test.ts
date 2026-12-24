import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import BackupManager from "../../components/settings/BackupManager";
import SecuritySettings from "../../components/settings/SecuritySettings";
import SettingsSwitch from "../../components/shared/SettingsSwitch";
import type { AppData } from "../../types";

// A guest: nobody is signed in and no cloud call is possible.
vi.mock("../cloud/supabase", () => ({
  auth: { currentUser: null },
  createCloudBackup: vi.fn(),
  getCloudBackups: vi.fn(),
  getCloudBackupData: vi.fn(),
  restoreCloudBackup: vi.fn()
}));

// The fingerprint plugin only loads inside the installed app.
vi.mock("../security/biometric", () => ({
  authenticateBiometric: vi.fn(),
  isBiometricAvailable: vi.fn()
}));

const data = { transactions: [], pendingPayments: [] } as unknown as AppData;

describe("Settings screens for a guest", () => {
  it("never claims cloud protection or offers a cloud backup", () => {
    const html = renderToStaticMarkup(
      createElement(BackupManager, { currentData: data, onRestore: () => {} })
    );

    expect(html).toContain("This device only");
    expect(html).not.toContain("Cloud protected");
    expect(html).not.toContain("Create manual backup");
    expect(html).not.toContain("Backup history");
  });

  it("does not say a guest signed in with Google", () => {
    const html = renderToStaticMarkup(createElement(SecuritySettings));

    expect(html).toContain("Guest mode. You are not signed in.");
    expect(html).not.toContain("Google");
  });
});

describe("SettingsSwitch", () => {
  it("exposes its state and its row title to screen readers", () => {
    const html = renderToStaticMarkup(
      createElement(SettingsSwitch, {
        checked: true,
        labelId: "row-title",
        onToggle: () => {}
      })
    );

    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('aria-labelledby="row-title"');
  });
});
