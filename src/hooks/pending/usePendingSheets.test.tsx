// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PendingPayment } from "../../types";
import { renderHook, unmountAll } from "../../testing/render";
import { usePendingSheets } from "./usePendingSheets";

const saved: PendingPayment = {
  id: "p1",
  customerName: "Ram",
  clientName: "Sita",
  expectedAmount: 1000,
  expectedDate: "2026-06-10",
  status: "partially_paid",
  receipts: [{ id: "r1", amount: 400, receivedDate: "2026-06-01", method: "Cash" }],
  createdAt: 1,
  updatedAt: 1
};

const form = (values: Record<string, string>): FormData => {
  const data = new FormData();
  Object.entries(values).forEach(([key, value]) => data.set(key, value));
  return data;
};

const onChange = vi.fn();
const onReceive = vi.fn();
const onEdit = vi.fn();

const setup = () =>
  renderHook(() =>
    usePendingSheets({
      payments: [saved],
      categories: [],
      onChange,
      onReceive,
      onEdit
    })
  );

const receipt = { amount: "600", receivedDate: "2026-06-05", method: "UPI" };

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-06-15T12:00:00") });
  onChange.mockReset();
  onReceive.mockReset();
  onEdit.mockReset();
});

afterEach(() => {
  unmountAll();
  vi.useRealTimers();
});

describe("add form", () => {
  it("puts the new payment first and keeps the others", () => {
    const hook = setup();
    let message: string | null = "";

    act(() => {
      message = hook.current.submitAdd(
        form({ customerName: "Krishna", expectedAmount: "250.50" })
      );
    });

    expect(message).toBeNull();
    const [list] = onChange.mock.calls[0];
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({
      customerName: "Krishna",
      expectedAmount: 250.5,
      status: "pending",
      receipts: []
    });
    expect(list[1]).toBe(saved);
  });

  it("saves nothing without an amount", () => {
    const hook = setup();

    expect(hook.current.submitAdd(form({ customerName: "Krishna" }))).toBe(
      "Enter an amount above 0."
    );
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("receive form", () => {
  it("records the receipt once when saved twice quickly", () => {
    const hook = setup();

    act(() => {
      hook.current.submitReceive("p1", form(receipt));
      hook.current.submitReceive("p1", form(receipt));
    });

    expect(onReceive).toHaveBeenCalledTimes(1);
    expect(onReceive.mock.calls[0][0]).toBe("p1");
    expect(onReceive.mock.calls[0][1]).toMatchObject({
      amount: 600,
      method: "UPI",
      receivedDate: "2026-06-05"
    });
  });

  it("accepts another receipt after a moment", () => {
    const hook = setup();

    act(() => {
      hook.current.submitReceive("p1", form(receipt));
    });
    act(() => {
      vi.advanceTimersByTime(800);
    });
    act(() => {
      hook.current.submitReceive("p1", form(receipt));
    });

    expect(onReceive).toHaveBeenCalledTimes(2);
  });

  it("refuses more than is still due", () => {
    const hook = setup();

    const message = hook.current.submitReceive(
      "p1",
      form({ ...receipt, amount: "600.01" })
    );

    expect(message).toContain("is still due");
    expect(onReceive).not.toHaveBeenCalled();
  });

  it("says when the payment is gone", () => {
    const hook = setup();

    expect(hook.current.submitReceive("missing", form(receipt))).toBe(
      "This payment is no longer in the list."
    );
    expect(onReceive).not.toHaveBeenCalled();
  });
});

describe("edit form", () => {
  const edit = { customerName: "Ram", expectedAmount: "900" };

  it("opens with the saved clients", () => {
    const hook = setup();

    act(() => hook.current.openEditForm("p1"));

    expect(hook.current.editClients).toEqual(["Sita"]);
    expect(hook.current.sheetPayment).toBe(saved);
  });

  it("passes a valid change on", () => {
    const hook = setup();

    expect(hook.current.submitEdit("p1", form(edit))).toBeNull();
    expect(onEdit).toHaveBeenCalledWith(
      "p1",
      expect.objectContaining({ expectedAmount: 900 })
    );
  });

  it("refuses an expected amount below what was received", () => {
    const hook = setup();

    const message = hook.current.submitEdit(
      "p1",
      form({ ...edit, expectedAmount: "399" })
    );

    expect(message).toContain("already received");
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("says when the payment is gone", () => {
    const hook = setup();

    expect(hook.current.submitEdit("missing", form(edit))).toBe(
      "This payment is no longer in the list."
    );
    expect(onEdit).not.toHaveBeenCalled();
  });
});
