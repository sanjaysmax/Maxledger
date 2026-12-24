import { formatDate } from "../money/format";

export type FilterChipKey = "type" | "category" | "date" | "amount" | "sort";

export type FilterChipInfo = { key: FilterChipKey; label: string };

type Controls = {
  type: string;
  category: string;
  dateFrom: string;
  dateTo: string;
  amountMin: string;
  amountMax: string;
  sortOrder: "newest" | "oldest";
};

/**
 * The filters that are on, as short labels for the chips under the Home search
 * box. A date range and an amount range are one chip each, even when only one
 * end is set. The search text is not a chip (it is visible in the box itself).
 * Display only: it never changes what the list shows.
 */
export function activeFilterChips(
  controls: Controls,
  categoryLabel: (category: string) => string
): FilterChipInfo[] {
  const chips: FilterChipInfo[] = [];
  const { dateFrom, dateTo, amountMin, amountMax } = controls;

  if (controls.type !== "all") {
    chips.push({
      key: "type",
      label: controls.type === "income" ? "Income" : "Expenses"
    });
  }

  if (controls.category !== "all") {
    chips.push({ key: "category", label: categoryLabel(controls.category) });
  }

  if (dateFrom || dateTo) {
    chips.push({
      key: "date",
      label:
        dateFrom && dateTo
          ? `${formatDate(dateFrom)} – ${formatDate(dateTo)}`
          : dateFrom
            ? `From ${formatDate(dateFrom)}`
            : `Until ${formatDate(dateTo)}`
    });
  }

  if (amountMin !== "" || amountMax !== "") {
    chips.push({
      key: "amount",
      label:
        amountMin !== "" && amountMax !== ""
          ? `₹${amountMin} – ₹${amountMax}`
          : amountMin !== ""
            ? `Min ₹${amountMin}`
            : `Max ₹${amountMax}`
    });
  }

  if (controls.sortOrder !== "newest") {
    chips.push({ key: "sort", label: "Oldest first" });
  }

  return chips;
}
