/**
 * Main category / sub category in the PDF, Excel and CSV exports.
 *
 * An entry under a sub category is saved with the sub category's plain name.
 * Its main category comes from the category list (`parentId`). Old entries
 * with a text `subCategory` under a plain category must still export.
 */
import { describe, expect, it, vi } from "vitest";
import type { Category, Transaction } from "../../types";
import {
  categoryPlace,
  exportCategoryOptions,
  matchesExportSelection
} from "../categories/categoryTree";
import { buildTransactionsCsv, withCsvTitle } from "./export";
import { financialReportSheets, fullDataSheets, transactionsSheet } from "./excel";
import { buildLedgerModel } from "./reportModel";
import { buildReportHtml } from "./report";
import { createWriter, drawLedgerReport } from "./pdfDocuments";
import type { PdfSurface } from "./pdfSurface";

// report.ts reads the signed-in name from the Supabase client, which cannot start in Node.
vi.mock("../cloud/supabase", () => ({ auth: { currentUser: null } }));

const category = (id: string, name: string, extra: Partial<Category> = {}): Category => ({
  id,
  name,
  type: "expense",
  color: "#000",
  icon: "x",
  ...extra
});

const categories: Category[] = [
  category("food", "Food"),
  category("snacks", "Snacks", { parentId: "food" }),
  category("groceries", "Groceries", { parentId: "food" }),
  category("fuel", "Fuel"),
  category("salary", "Salary", { type: "income" })
];

const entry = (
  id: string,
  name: string,
  amount: number,
  extra: Partial<Transaction> = {}
): Transaction => ({
  id,
  title: `Entry ${id}`,
  amount,
  category: name,
  type: "expense",
  date: "2026-11-02",
  createdAt: 1,
  updatedAt: 1,
  ...extra
});

const transactions: Transaction[] = [
  entry("a", "Snacks", 120.1),
  entry("b", "Snacks", 80.2),
  entry("c", "Groceries", 300),
  entry("d", "Fuel", 499.7, { subCategory: "Petrol" }),
  entry("e", "Salary", 9000, { type: "income" })
];

describe("categoryPlace", () => {
  it("puts a sub category entry under its main category", () => {
    expect(categoryPlace(categories, transactions[0])).toEqual({
      main: "Food",
      sub: "Snacks"
    });
  });

  it("keeps a plain category as the main with no sub", () => {
    expect(
      categoryPlace(categories, entry("x", "Salary", 1, { type: "income" }))
    ).toEqual({
      main: "Salary",
      sub: ""
    });
  });

  it("uses the old text sub category under a plain category", () => {
    expect(categoryPlace(categories, transactions[3])).toEqual({
      main: "Fuel",
      sub: "Petrol"
    });
  });

  it("works for an unknown category and for no category list", () => {
    expect(categoryPlace([], entry("x", "Gone", 1))).toEqual({ main: "Gone", sub: "" });
    expect(categoryPlace(categories, entry("x", "Gone", 1))).toEqual({
      main: "Gone",
      sub: ""
    });
  });
});

describe("export category choices", () => {
  it("lists each main once, with its sub categories after it", () => {
    expect(
      exportCategoryOptions(categories, transactions).map(option => option.key)
    ).toEqual([
      "Food",
      "Food › Groceries",
      "Food › Snacks",
      "Fuel",
      "Fuel › Petrol",
      "Salary"
    ]);
  });

  it("choosing a main includes all its sub categories", () => {
    const rows = transactions.filter(item =>
      matchesExportSelection(categories, item, ["Food"])
    );

    expect(rows.map(item => item.id)).toEqual(["a", "b", "c"]);
  });

  it("choosing one sub category includes only that one", () => {
    const rows = transactions.filter(item =>
      matchesExportSelection(categories, item, ["Food › Snacks"])
    );

    expect(rows.map(item => item.id)).toEqual(["a", "b"]);
  });

  it("an empty choice means everything", () => {
    expect(transactions.every(item => matchesExportSelection(categories, item, []))).toBe(
      true
    );
  });
});

describe("CSV export", () => {
  const lines = buildTransactionsCsv(transactions, categories)
    .replace("\uFEFF", "")
    .trim()
    .split("\r\n");

  it("has Category (main) then Sub Category columns", () => {
    expect(lines[0].split(",").slice(0, 6)).toEqual([
      "Date",
      "Title",
      "Type",
      "Category",
      "Sub Category",
      "Amount"
    ]);
  });

  it("writes the main category and the sub category for a sub category entry", () => {
    expect(lines[1]).toBe("2026-11-02,Entry a,Expense,Food,Snacks,120.10,,,");
  });

  it("leaves the sub category empty for a plain entry and keeps the money exact", () => {
    expect(lines.find(line => line.includes("Entry e"))).toBe(
      "2026-11-02,Entry e,Income,Salary,,9000.00,,,"
    );
  });

  it("still works with no category list", () => {
    const old = buildTransactionsCsv([transactions[3]]).split("\r\n")[1];

    expect(old).toBe("2026-11-02,Entry d,Expense,Fuel,Petrol,499.70,,,");
  });
});

describe("Excel export", () => {
  it("fills Category with the main and Sub Category with the sub", () => {
    const sheet = transactionsSheet(transactions, "Transactions", categories);
    const a = sheet.rows.find(row => row[1] === "Entry a");

    expect(sheet.headers.slice(3, 6)).toEqual(["Category", "Sub Category", "Amount"]);
    expect(a?.slice(3, 6)).toEqual(["Food", "Snacks", 120.1]);
  });

  it("rolls the Categories sheet up to main categories without double counting", () => {
    const sheets = financialReportSheets(transactions, "Nov", categories);
    const sheet = sheets.find(item => item.name === "Categories");
    const food = sheet?.rows.find(row => row[0] === "Food");

    expect(sheet?.headers).toEqual([
      "Category",
      "Type",
      "Total",
      "Transactions",
      "Share of Type %"
    ]);
    expect(sheet?.rows.map(row => row[0])).toEqual(["Food", "Fuel", "Salary"]);
    expect(food).toEqual(["Food", "Expense", 500.3, 3, 50.03]);
  });

  it("adds a Sub Categories sheet that adds up to its main", () => {
    const sheets = financialReportSheets(transactions, "Nov", categories);
    const sheet = sheets.find(item => item.name === "Sub Categories");

    expect(sheet?.headers).toEqual([
      "Category",
      "Sub Category",
      "Type",
      "Total",
      "Transactions",
      "Share of Category %"
    ]);
    expect(sheet?.rows).toEqual([
      ["Food", "Groceries", "Expense", 300, 1, 59.96],
      ["Food", "Snacks", "Expense", 200.3, 2, 40.04],
      ["Fuel", "Petrol", "Expense", 499.7, 1, 100]
    ]);
    expect(sheet?.moneyColumns).toEqual([3]);
  });

  it("names the main category on the full export's Categories sheet", () => {
    const sheet = fullDataSheets({
      transactions,
      pendingPayments: [],
      categories,
      accounts: []
    } as never).find(item => item.name === "Categories");

    expect(sheet?.headers).toEqual(["Category", "Type", "Main Category"]);
    expect(sheet?.rows).toContainEqual(["Snacks", "Expense", "Food"]);
    expect(sheet?.rows).toContainEqual(["Food", "Expense", ""]);
  });
});

describe("report model", () => {
  it("rolls category rows up to the main with its sub rows inside", () => {
    const model = buildLedgerModel(transactions, categories);
    const [first, second] = model.expenseCategories;

    expect(second.category).toBe("Fuel");
    expect(first).toMatchObject({ category: "Food", total: 500.3, count: 3 });
    expect(first.subs?.map(sub => [sub.name, sub.total, sub.count])).toEqual([
      ["Groceries", 300, 1],
      ["Snacks", 200.3, 2]
    ]);
    expect(model.expenseCategories.reduce((sum, row) => sum + row.total, 0)).toBeCloseTo(
      1000,
      2
    );
  });

  it("is unchanged when there are no sub categories", () => {
    const model = buildLedgerModel([entry("z", "Fuel", 10)]);

    expect(model.expenseCategories).toEqual([
      { category: "Fuel", total: 10, count: 1, share: 100 }
    ]);
  });
});

function textOf(run: (surface: PdfSurface) => void): string[] {
  const texts: string[] = [];
  let pages = 1;
  const surface: PdfSurface = {
    pageWidth: 210,
    pageHeight: 297,
    setFont: () => undefined,
    setFontSize: () => undefined,
    setTextColor: () => undefined,
    setFillColor: () => undefined,
    setDrawColor: () => undefined,
    setLineWidth: () => undefined,
    text: value => void texts.push(value),
    textWidth: value => value.length * 1.6,
    rect: () => undefined,
    line: () => undefined,
    polygon: () => undefined,
    addPage: () => void (pages += 1),
    pageCount: () => pages,
    goToPage: () => undefined
  };

  run(surface);

  return texts;
}

describe("PDF export", () => {
  const options = {
    subtitles: ["Report"],
    transactions,
    netLabel: "Net",
    includeMonthly: false
  };

  it("shows the main category with its sub categories nested under it", () => {
    const texts = textOf(surface =>
      drawLedgerReport(createWriter(surface, "ledger"), { ...options, categories })
    ).join("|");

    expect(texts).toContain("Snacks");
    expect(texts).toContain("Groceries");
    expect(texts).toContain("Petrol");
  });

  it("the HTML fallback shows the same main and sub categories", () => {
    const html = buildReportHtml({
      ...options,
      title: "T",
      subtitles: ["S"],
      categories
    });

    expect(html).toContain("Snacks");
    expect(html).toContain("Groceries");
    expect(html).toContain("Food");
  });
});

describe("CSV title lines", () => {
  it("puts one BOM, a safe title and a blank line above the table", () => {
    const out = withCsvTitle("\uFEFFDate,Amount\r\n", "=Team, list");

    expect(out.startsWith('\uFEFF"\'=Team, list"\r\n')).toBe(true);
    expect(out).toContain("MaxLedger - Generated ");
    expect(out).toContain("\r\n\r\nDate,Amount\r\n");
    expect(out.lastIndexOf("\uFEFF")).toBe(0);
  });
});
