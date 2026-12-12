import { describe, expect, it, vi } from "vitest";
import type { Transaction } from "../types";
import { buildTransactionsCsv } from "./export";
import { financialReportSheets } from "./excel";
import { buildReportHtml } from "./report";
import { buildClientLabels } from "./transactionClients";

// report.ts reads the signed-in user; keep the real sign-in client out of the test.
vi.mock("./supabase", () => ({ auth: { currentUser: null } }));

const tx = (id: string, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  title: `Entry ${id}`,
  amount: 100,
  category: "Event",
  type: "income",
  date: "2026-03-01",
  createdAt: 1,
  updatedAt: 1,
  ...extra
});

const items = [tx("a"), tx("b"), tx("c")];
const labels = buildClientLabels(items, item =>
  item.id === "a" ? ["Ram", "Krishna"] : item.id === "b" ? ["=SUM(1)"] : []
);

describe("client details in exports", () => {
  it("adds a Client column to the CSV, guarded against formulas", () => {
    const lines = buildTransactionsCsv(items, [], labels).replace("﻿", "").trim().split("\r\n");
    expect(lines[0].endsWith(",Client")).toBe(true);
    expect(lines.some(line => line.endsWith('"Ram, Krishna"'))).toBe(true);
    expect(lines.some(line => line.endsWith(",'=SUM(1)"))).toBe(true);
  });

  it("guards client names that start with a tab or carriage return", () => {
    const rows = [tx("t"), tx("r")];
    const csv = buildTransactionsCsv(
      rows,
      [],
      new Map([["t", "\tcmd"], ["r", "\rcmd"]])
    );
    expect(csv).toContain("'\tcmd");
    expect(csv).toContain("\"'\rcmd\"");
  });

  it("keeps the old CSV when no clients are given", () => {
    const header = buildTransactionsCsv(items).replace("﻿", "").split("\r\n")[0];
    expect(header.endsWith(",Notes")).toBe(true);
  });

  it("adds a Client column to the Excel transactions sheet", () => {
    const sheet = financialReportSheets(items, "Mar", [], labels).find(s => s.name === "Transactions")!;
    expect(sheet.headers.at(-1)).toBe("Client");
    expect(sheet.rows.map(row => row.at(-1))).toContain("Ram, Krishna");
  });

  it("adds a Client column to the PDF details table, escaped", () => {
    const html = buildReportHtml({
      title: "T", subtitles: [], transactions: items, netLabel: "Net",
      includeMonthly: false, clients: new Map([["a", "<b>Ram</b>"]])
    });
    expect(html).toContain("Client");
    expect(html).toContain("&lt;b&gt;Ram&lt;/b&gt;");
  });
});
