// @vitest-environment jsdom
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLOUD_SAVE_QUIET_MS, EMPTY_DATA } from "../../appConfig";
import { render, unmountAll } from "../../testing/render";
import type { AppData } from "../../types";
import { useCloudSync } from "./useCloudSync";

const store = vi.hoisted(() => ({
  saveData: vi.fn(),
  saveDataMerged: vi.fn(),
  hasCloudAccount: vi.fn()
}));
vi.mock("../../services/saving/storage", () => store);
vi.mock("../../services/ui/toast", () => ({ dismissToast: vi.fn() }));

const ledger = (restoreEpoch: number): AppData => ({ ...EMPTY_DATA, restoreEpoch });

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  store.hasCloudAccount.mockReturnValue(true);
  store.saveData.mockResolvedValue("local-only");
  store.saveDataMerged.mockResolvedValue({ status: "synced" });
});
afterEach(() => {
  unmountAll();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const settle = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

function setup(first = ledger(1), holding = false) {
  const dataRef = { current: first };
  const setData = vi.fn();
  const setStorageError = vi.fn();
  const holdCloudRef = { current: holding };
  const undoEntryRef = { current: null };
  let api!: ReturnType<typeof useCloudSync>;
  let change!: (next: AppData) => void;

  function Probe() {
    const [data, setLocal] = useState(first);
    change = next => {
      dataRef.current = next;
      setLocal(next);
    };
    api = useCloudSync({
      data,
      setData,
      dataRef,
      loaded: true,
      setStorageError,
      holdCloudRef,
      undoEntryRef
    });
    return null;
  }

  render(<Probe />);
  return {
    dataRef,
    setData,
    setStorageError,
    api: () => api,
    change: (next: AppData) => act(() => change(next))
  };
}

describe("useCloudSync", () => {
  it("starts no upload when the screen closes during the phone write", async () => {
    let written!: (status: string) => void;
    store.saveData.mockReturnValue(new Promise(resolve => (written = resolve)));

    setup();
    unmountAll(); // sign-out or account switch
    written("local-only");
    await settle(CLOUD_SAVE_QUIET_MS);

    expect(store.saveDataMerged).not.toHaveBeenCalled();
  });

  it("saves on the phone at once and uploads only the latest after a pause", async () => {
    const { change, api } = setup();
    await settle();
    const latest = ledger(2);
    change(latest);
    await settle();

    expect(store.saveData).toHaveBeenLastCalledWith(latest, { localOnly: true });
    expect(store.saveDataMerged).not.toHaveBeenCalled();

    await settle(CLOUD_SAVE_QUIET_MS);
    expect(store.saveDataMerged).toHaveBeenCalledOnce();
    expect(store.saveDataMerged.mock.calls[0][0]).toBe(latest);
    expect(api().syncState).toBe("synced");
  });

  it.each([
    ["an Undo is showing", true, true],
    ["signed out", false, false]
  ])("does not upload when %s", async (_name, holding, signedIn) => {
    store.hasCloudAccount.mockReturnValue(signedIn);
    const { api } = setup(ledger(1), holding);
    await settle(CLOUD_SAVE_QUIET_MS);

    expect(store.saveData).toHaveBeenCalled();
    expect(store.saveDataMerged).not.toHaveBeenCalled();
    expect(api().syncState).toBe("local");
  });

  it("shows another phone's changes only when no newer edit was made", async () => {
    store.saveDataMerged.mockResolvedValue({ status: "synced", merged: ledger(9) });
    const shown = setup();
    await settle(CLOUD_SAVE_QUIET_MS);
    expect(shown.setData).toHaveBeenCalledOnce();

    const stale = setup();
    stale.dataRef.current = ledger(5);
    await settle(CLOUD_SAVE_QUIET_MS);
    expect(stale.setData).not.toHaveBeenCalled();
  });

  it("sends a waiting upload when the app is left", async () => {
    setup();
    await settle();
    await act(async () => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(store.saveDataMerged).toHaveBeenCalledOnce();
  });

  it("uploads at once on retry", async () => {
    const { api } = setup();
    await settle();
    act(() => api().retrySync());
    await settle(1);
    expect(store.saveDataMerged).toHaveBeenCalledOnce();
  });

  it.each([
    [true, "error", "boom"],
    [false, "offline", ""]
  ])("reports a failed upload (online: %s)", async (online, state, message) => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(online);
    store.saveDataMerged.mockRejectedValue(new Error("boom"));
    const { api, setStorageError } = setup();
    await settle(CLOUD_SAVE_QUIET_MS);

    expect(api().syncState).toBe(state);
    expect(setStorageError).toHaveBeenLastCalledWith(message);
  });

  it("fetches cloud changes when the app comes back to the front", async () => {
    setup();
    await settle(CLOUD_SAVE_QUIET_MS);
    store.saveDataMerged.mockClear();

    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(store.saveDataMerged).toHaveBeenCalledOnce();
  });
});
