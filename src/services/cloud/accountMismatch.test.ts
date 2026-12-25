import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ from: vi.fn() }));

vi.mock("./supabaseClient", () => ({
  supabase: {
    from: h.from,
    auth: {
      onAuthStateChange: () => undefined,
      getSession: async () => ({
        data: { session: { user: { id: "cloud-b", user_metadata: {} } } }
      })
    }
  }
}));

import { createAutomaticCloudBackup, createCloudBackup } from "./cloudBackups";
import { getCloudData, saveCloudDataMerged } from "./cloudLedger";

describe("cloud calls made for an account that is no longer signed in", () => {
  it.each([
    ["read", () => getCloudData("a")],
    ["save", () => saveCloudDataMerged("a", {}, local => local)],
    ["backup", () => createCloudBackup("a", {})],
    ["automatic backup", () => createAutomaticCloudBackup("a", {})]
  ])("refuses a %s without touching the database", async (_name, call) => {
    await expect(call()).rejects.toThrow("account changed");
    expect(h.from).not.toHaveBeenCalled();
  });
});
