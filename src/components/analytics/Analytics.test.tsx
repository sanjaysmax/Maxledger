// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buttonNamed, click, render, unmountAll } from "../../testing/render";
import type { Transaction } from "../../types";
import Analytics from "./Analytics";

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});
afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
});

const entry = (id: string, date: string): Transaction => ({
  id,
  type: "expense",
  title: id,
  amount: 100,
  category: "Food",
  date,
  createdAt: 1,
  updatedAt: 1
});

describe("Analytics", () => {
  it("exports only the entries in the chosen month", async () => {
    const onExportCSV = vi.fn();
    render(
      <Analytics
        transactions={[entry("in", "2026-11-30"), entry("out", "2026-12-01")]}
        pendingPayments={[]}
        period={{
          mode: "monthly",
          month: "2026-11",
          year: "2026",
          from: "",
          to: ""
        }}
        onPeriodChange={vi.fn()}
        onExportCSV={onExportCSV}
      />
    );

    await click(buttonNamed("CSV"));

    expect(onExportCSV.mock.calls[0][0].map((item: Transaction) => item.id)).toEqual([
      "in"
    ]);
  });
});
