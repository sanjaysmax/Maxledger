// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_DATA } from "../../appConfig";
import { render, renderHook, unmountAll } from "../../testing/render";
import type { AppData } from "../../types";
import { useDataHandlers } from "./useDataHandlers";

const mocks = vi.hoisted(() => ({
  dismissToast: vi.fn(),
  showToast: vi.fn(),
  confirmAction: vi.fn(),
  readBackup: vi.fn(),
  saveSafetyCopy: vi.fn()
}));
const { dismissToast, showToast, confirmAction, readBackup, saveSafetyCopy } = mocks;
vi.mock("../../services/ui/toast", () => ({
  dismissToast: mocks.dismissToast,
  showToast: mocks.showToast
}));
vi.mock("../../services/ui/confirm", () => ({ confirmAction: mocks.confirmAction }));
vi.mock("../../services/data/restore", () => ({
  readBackup: mocks.readBackup,
  describeBackup: () => "summary"
}));
vi.mock("../../services/data/restoreSafety", () => ({
  saveSafetyCopy: mocks.saveSafetyCopy
}));
beforeEach(() => vi.resetAllMocks());
afterEach(unmountAll);

describe("restoreLedger", () => {
  it("ends a pending undo, saves the restored copy and goes Home", () => {
    const setData = vi.fn();
    const onRestored = vi.fn();
    let handlers!: ReturnType<typeof useDataHandlers>;

    function Probe() {
      handlers = useDataHandlers({
        setData,
        dataRef: { current: {} as AppData },
        applyUndoable: vi.fn(),
        onRestored
      });
      return null;
    }

    render(<Probe />);
    act(() => handlers.restoreLedger({ transactions: [], restoreEpoch: 7 } as never));

    expect(dismissToast).toHaveBeenCalledOnce();
    expect(setData.mock.calls[0][0]).toMatchObject({
      restoreEpoch: 7,
      budgets: [],
      cashDistributions: []
    });
    expect(onRestored).toHaveBeenCalledOnce();
  });
});

const HOUR = 3_600_000;

function setup(data: Partial<AppData> = {}) {
  const dataRef = { current: { ...EMPTY_DATA, ...data } as AppData };
  const setData = vi.fn(next => {
    dataRef.current = typeof next === "function" ? next(dataRef.current) : next;
  });
  const applyUndoable = vi.fn();
  const onRestored = vi.fn();
  const hook = renderHook(() =>
    useDataHandlers({ setData, dataRef, applyUndoable, onRestored })
  );

  return { hook, dataRef, setData, applyUndoable, onRestored };
}

describe("handleRestore", () => {
  const current = { restoreEpoch: Date.now() + HOUR };
  const pick = () => ({ target: { files: [{}], value: "x" } }) as never;

  beforeEach(() => {
    readBackup.mockResolvedValue({
      data: { ...EMPTY_DATA, restoreEpoch: 1 },
      skipped: 0
    });
  });

  it("copies the current ledger first, then restores with a newer marker", async () => {
    confirmAction.mockResolvedValue(true);
    saveSafetyCopy.mockResolvedValue("saved-file");
    const { hook, dataRef, onRestored } = setup(current);

    await act(() => hook.current.handleRestore(pick()));

    expect(saveSafetyCopy.mock.calls[0][0].restoreEpoch).toBe(current.restoreEpoch);
    expect(dataRef.current.restoreEpoch).toBeGreaterThan(current.restoreEpoch);
    expect(onRestored).toHaveBeenCalledOnce();
  });

  it.each([
    ["the restore is cancelled", [false], "saved-file"],
    ["no safety copy could be saved and that is refused", [true, false], "failed"]
  ])("changes nothing when %s", async (_name, answers, copy) => {
    answers.forEach(answer => confirmAction.mockResolvedValueOnce(answer));
    saveSafetyCopy.mockResolvedValue(copy);
    const { hook, setData } = setup(current);

    await act(() => hook.current.handleRestore(pick()));

    expect(setData).not.toHaveBeenCalled();
  });

  it("says why a damaged file was refused and changes nothing", async () => {
    readBackup.mockRejectedValue(new Error("damaged"));
    const { hook, setData } = setup();

    await act(() => hook.current.handleRestore(pick()));

    expect(showToast).toHaveBeenCalledWith("damaged");
    expect(setData).not.toHaveBeenCalled();
  });
});

describe("ledger changes", () => {
  const event = {
    id: "e1",
    eventName: "Wedding",
    eventAttendedDate: "2026-12-01",
    members: [],
    createdAt: 1,
    updatedAt: 1
  };

  it("makes deleting an event undoable instead of saving it straight away", () => {
    const { hook, setData, applyUndoable } = setup({ cashDistributions: [event] });

    act(() => hook.current.handleDistributionsChange([]));

    expect(applyUndoable.mock.calls[0][1]).toBe("Event deleted");
    expect(applyUndoable.mock.calls[0][0].deletedTransactionIds).toContain("e1");
    expect(setData).not.toHaveBeenCalled();
  });

  it("files a receipt once as income of the same amount", () => {
    const payment = {
      id: "p1",
      customerName: "Asha",
      expectedAmount: 800,
      expectedDate: "",
      status: "pending" as const,
      receipts: [],
      createdAt: 1,
      updatedAt: 1
    };
    const { hook, dataRef } = setup({ pendingPayments: [payment] });
    const receipt = {
      id: "r1",
      amount: 300,
      receivedDate: "2026-12-20",
      method: "Cash"
    };

    act(() => hook.current.handleReceive("p1", receipt));
    act(() => hook.current.handleReceive("p1", receipt));

    expect(dataRef.current.transactions.map(item => item.amount)).toEqual([300]);
    expect(dataRef.current.pendingPayments[0].receipts).toHaveLength(1);
  });
});
