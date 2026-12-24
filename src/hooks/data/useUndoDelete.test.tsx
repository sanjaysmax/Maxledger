// @vitest-environment jsdom
import { act, type SetStateAction } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_DATA } from "../../appConfig";
import { renderHook, unmountAll } from "../../testing/render";
import type { AppData, Transaction } from "../../types";
import { useUndoDelete } from "./useUndoDelete";

type Toast = { actions: { onClick: () => void }[]; onClose: () => void };

const showToast = vi.hoisted(() => vi.fn());
vi.mock("../../services/ui/toast", () => ({ showToast }));

beforeEach(() => {
  vi.useFakeTimers();
  showToast.mockClear();
});
afterEach(() => {
  unmountAll();
  vi.useRealTimers();
});

const entry = (id: string): Transaction => ({
  id,
  type: "income",
  title: id,
  amount: 100,
  category: "Salary",
  date: "2026-01-05",
  createdAt: 1,
  updatedAt: 1
});

function setup() {
  const dataRef = {
    current: { ...EMPTY_DATA, transactions: [entry("a"), entry("b")] } as AppData
  };
  const holdCloudRef = { current: false };
  const retrySync = vi.fn();
  const setData = (next: SetStateAction<AppData>) => {
    dataRef.current = typeof next === "function" ? next(dataRef.current) : next;
  };
  const hook = renderHook(() =>
    useUndoDelete({
      setData,
      dataRef,
      holdCloudRef,
      undoEntryRef: { current: null },
      snapshotList: vi.fn(),
      retrySync
    })
  );
  const ids = () => dataRef.current.transactions.map(item => item.id);
  const toast = (at: number) => showToast.mock.calls[at][1] as Toast;

  return { hook, dataRef, holdCloudRef, retrySync, ids, toast };
}

describe("useUndoDelete", () => {
  it("holds the cloud upload until the delete is final", () => {
    const { hook, holdCloudRef, retrySync, ids, toast } = setup();

    act(() => hook.current.deleteTransaction("a"));
    expect(ids()).toEqual(["b"]);
    expect(holdCloudRef.current).toBe(true);
    expect(retrySync).not.toHaveBeenCalled();

    act(() => {
      toast(0).onClose();
      vi.runAllTimers();
    });
    expect(holdCloudRef.current).toBe(false);
    expect(retrySync).toHaveBeenCalledOnce();
  });

  it("brings the entry back and drops its delete record on Undo", () => {
    const { hook, dataRef, ids, toast } = setup();

    act(() => hook.current.deleteTransaction("a"));
    act(() => toast(0).actions[0].onClick());

    expect(ids().sort()).toEqual(["a", "b"]);
    expect(dataRef.current.deletedTransactionIds ?? []).not.toContain("a");
  });

  it("can undo only the latest of two deletes", () => {
    // The hook keeps one undo entry across renders, so share the same ref.
    const { dataRef, ids, toast } = setup();
    const undoEntryRef = { current: null };
    const shared = renderHook(() =>
      useUndoDelete({
        setData: next => {
          dataRef.current = typeof next === "function" ? next(dataRef.current) : next;
        },
        dataRef,
        holdCloudRef: { current: false },
        undoEntryRef,
        snapshotList: vi.fn(),
        retrySync: vi.fn()
      })
    );

    act(() => shared.current.deleteTransaction("a"));
    act(() => shared.current.deleteTransaction("b"));
    act(() => toast(0).actions[0].onClick());

    expect(ids()).toEqual([]);
  });

  it("does nothing for an id that is not there", () => {
    const { hook, ids } = setup();

    act(() => hook.current.deleteTransaction("zzz"));

    expect(ids()).toEqual(["a", "b"]);
    expect(showToast).not.toHaveBeenCalled();
  });
});
