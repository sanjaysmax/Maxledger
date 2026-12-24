import { describe, expect, it } from "vitest";
import { canShowMerged, cloudPushDelay, shouldRefreshFromCloud } from "./syncRules";

describe("cloudPushDelay", () => {
  it("waits for a pause in editing while the app is on screen", () => {
    expect(cloudPushDelay(false, "visible", 4000)).toBe(4000);
  });

  it("uploads at once after a retry", () => {
    expect(cloudPushDelay(true, "visible", 4000)).toBe(0);
  });

  it("uploads at once when the app is not on screen", () => {
    expect(cloudPushDelay(false, "hidden", 4000)).toBe(0);
  });
});

describe("shouldRefreshFromCloud", () => {
  const ready = {
    visibility: "visible",
    holdingForUndo: false,
    uploadWaiting: false,
    signedIn: true
  };

  it("refreshes when the app returns and nothing else is waiting", () => {
    expect(shouldRefreshFromCloud(ready)).toBe(true);
  });

  it.each([
    ["the app is hidden", { visibility: "hidden" }],
    ["an Undo is showing", { holdingForUndo: true }],
    ["an upload is waiting", { uploadWaiting: true }],
    ["nobody is signed in", { signedIn: false }]
  ])("does not refresh when %s", (_name, change) => {
    expect(shouldRefreshFromCloud({ ...ready, ...change })).toBe(false);
  });
});

describe("canShowMerged", () => {
  const saved = { id: "saved" };

  it("shows the merged copy when nothing changed since the save began", () => {
    expect(canShowMerged({ id: "merged" }, saved, saved)).toBe(true);
  });

  it("does not replace an edit made while the save was running", () => {
    expect(canShowMerged({ id: "merged" }, { id: "newer edit" }, saved)).toBe(false);
  });

  it("shows nothing when the cloud had no changes to bring in", () => {
    expect(canShowMerged(undefined, saved, saved)).toBe(false);
  });
});
