// @vitest-environment jsdom
import { act, type FormEvent } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY_DATA } from "../../appConfig";
import { renderHook, unmountAll } from "../../testing/render";
import type { AppData, Transaction } from "../../types";
import { useTransactionSheet } from "./useTransactionSheet";

vi.mock("../../services/ui/motionPref", () => ({ isReducedMotion: () => true }));
afterEach(unmountAll);

const entry: Transaction = {
  id: "t1",
  type: "income",
  title: "Shoot",
  amount: 800,
  category: "Salary",
  date: "2026-01-05",
  createdAt: 1,
  updatedAt: 1
};

function setup(transactions: Transaction[] = [entry]) {
  const data: AppData = {
    ...EMPTY_DATA,
    categories: [
      { id: "c1", name: "Salary", type: "income", color: "#000", icon: "x" },
      { id: "c2", name: "Food", type: "expense", color: "#000", icon: "x" }
    ],
    transactions
  };
  const setData = vi.fn();
  const sheet = renderHook(() =>
    useTransactionSheet({ data, setData, snapshotList: vi.fn() })
  );
  const saved = (): Transaction[] => setData.mock.calls[0][0](data).transactions;

  return { sheet, setData, saved };
}

/** Submits the hook's save with a real form holding these values. */
function submit(sheet: ReturnType<typeof setup>["sheet"], fields: object) {
  const form = document.createElement("form");

  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.name = name;
    input.value = String(value);
    form.append(input);
  }

  act(() =>
    sheet.current.saveTransaction({
      preventDefault: () => undefined,
      currentTarget: form
    } as unknown as FormEvent<HTMLFormElement>)
  );
}

const filled = {
  title: "Tea",
  type: "expense",
  category: "Food",
  amount: "10.25",
  date: "2026-02-01"
};

describe("useTransactionSheet", () => {
  it("adds a new entry with exactly what was typed", () => {
    const { sheet, saved } = setup();

    act(() => sheet.current.openAddFormOfType("expense"));
    submit(sheet, filled);

    expect(saved()).toHaveLength(2);
    expect(saved().find(item => item.id !== "t1")).toMatchObject({
      title: "Tea",
      type: "expense",
      category: "Food",
      amount: 10.25
    });
    expect(sheet.current.showForm).toBe(false);
  });

  it("saves once when Save is tapped twice", () => {
    const { sheet, setData } = setup();

    act(() => sheet.current.openAddFormOfType("expense"));
    submit(sheet, filled);
    submit(sheet, filled);

    expect(setData).toHaveBeenCalledOnce();
  });

  it("refuses a missing title or a bad amount", () => {
    const { sheet, setData } = setup();

    act(() => sheet.current.openAddFormOfType("expense"));
    submit(sheet, { ...filled, title: " " });
    expect(sheet.current.fieldErrors.title).toBeTruthy();

    submit(sheet, { ...filled, amount: "1e3" });
    expect(sheet.current.fieldErrors.amount).toBeTruthy();
    expect(setData).not.toHaveBeenCalled();
  });

  it("changes only the name of income linked to a pending payment", () => {
    const linked = { ...entry, paymentId: "p1", receiptId: "r1" };
    const { sheet, saved } = setup([linked]);

    act(() => sheet.current.openEditForm(linked));
    expect(sheet.current.linkedLock).toBe(true);
    submit(sheet, { ...filled, title: "Renamed" });

    expect(saved()[0]).toMatchObject({
      title: "Renamed",
      amount: 800,
      type: "income",
      category: "Salary",
      date: "2026-01-05"
    });
  });
});
