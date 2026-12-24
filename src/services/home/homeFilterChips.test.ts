import { describe, expect, it } from "vitest";
import { activeFilterChips } from "./homeFilterChips";

const off = {
  type: "all",
  category: "all",
  dateFrom: "",
  dateTo: "",
  amountMin: "",
  amountMax: "",
  sortOrder: "newest" as const
};
const label = (name: string) => `[${name}]`;

describe("activeFilterChips", () => {
  it("has no chips when nothing is filtered", () => {
    expect(activeFilterChips(off, label)).toEqual([]);
  });

  it("shows the type, category and sort", () => {
    const chips = activeFilterChips(
      { ...off, type: "expense", category: "Food", sortOrder: "oldest" },
      label
    );

    expect(chips).toEqual([
      { key: "type", label: "Expenses" },
      { key: "category", label: "[Food]" },
      { key: "sort", label: "Oldest first" }
    ]);
    expect(activeFilterChips({ ...off, type: "income" }, label)[0].label).toBe("Income");
  });

  it("makes one date chip for a full or half range", () => {
    expect(
      activeFilterChips({ ...off, dateFrom: "2026-11-08", dateTo: "2026-11-20" }, label)
    ).toEqual([{ key: "date", label: "8 Nov 2026 – 20 Nov 2026" }]);
    expect(activeFilterChips({ ...off, dateFrom: "2026-11-08" }, label)[0].label).toBe(
      "From 8 Nov 2026"
    );
    expect(activeFilterChips({ ...off, dateTo: "2026-11-20" }, label)[0].label).toBe(
      "Until 20 Nov 2026"
    );
  });

  it("makes one amount chip for a full or half range, and keeps a typed 0", () => {
    expect(
      activeFilterChips({ ...off, amountMin: "100", amountMax: "500" }, label)
    ).toEqual([{ key: "amount", label: "₹100 – ₹500" }]);
    expect(activeFilterChips({ ...off, amountMin: "100" }, label)[0].label).toBe(
      "Min ₹100"
    );
    expect(activeFilterChips({ ...off, amountMax: "0" }, label)[0].label).toBe("Max ₹0");
  });
});
