import { describe, expect, it, vi } from "vitest";
import type { Transaction } from "../../types";
import { buildTransactionsCsv } from "./export";
import { fileSafe, financialReportSheets } from "./excel";
import { buildReportHtml } from "./report";
import { createWriter, drawLedgerReport } from "./pdfDocuments";
import type { PdfSurface } from "./pdfSurface";
import { buildClientLabels } from "../home/transactionClients";

// report.ts reads the signed-in user; keep the real sign-in client out of the test.
vi.mock("../cloud/supabase", () => ({ auth: { currentUser: null } }));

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

describe("file names", () => {
  it("keeps letters of any language so different clients do not collide", () => {
    // Vowel signs are combining marks, so they must be kept with the letters.
    expect(fileSafe("Mar 2026 · Client - राम")).toBe("Mar-2026-Client-राम");
    expect(fileSafe("Client - राम")).not.toBe(fileSafe("Client - कृष्ण"));
  });

  it("still strips symbols and falls back when nothing is left", () => {
    expect(fileSafe("a/b\\c:d*e")).toBe("a-b-c-d-e");
    expect(fileSafe("///")).toBe("Report");
  });

  it("cuts long names to 50 characters without a trailing dash", () => {
    const name = fileSafe(`${"a".repeat(49)} bbbbbb`);
    expect(name.length).toBeLessThanOrEqual(50);
    expect(name.endsWith("-")).toBe(false);
  });
});

describe("client details in exports", () => {
  it("adds a Client column to the CSV, guarded against formulas", () => {
    const lines = buildTransactionsCsv(items, [], labels)
      .replace("﻿", "")
      .trim()
      .split("\r\n");
    expect(lines[0].endsWith(",Client")).toBe(true);
    expect(lines.some(line => line.endsWith('"Ram, Krishna"'))).toBe(true);
    expect(lines.some(line => line.endsWith(",'=SUM(1)"))).toBe(true);
  });

  it("guards client names that start with a tab or carriage return", () => {
    const rows = [tx("t"), tx("r")];
    const csv = buildTransactionsCsv(
      rows,
      [],
      new Map([
        ["t", "\tcmd"],
        ["r", "\rcmd"]
      ])
    );
    expect(csv).toContain("'\tcmd");
    expect(csv).toContain('"\'\rcmd"');
  });

  it("keeps the old CSV when no clients are given", () => {
    const header = buildTransactionsCsv(items).replace("﻿", "").split("\r\n")[0];
    expect(header.endsWith(",Notes")).toBe(true);
  });

  it("adds a Client column to the Excel transactions sheet", () => {
    const sheet = financialReportSheets(items, "Mar", [], labels).find(
      s => s.name === "Transactions"
    )!;
    expect(sheet.headers.at(-1)).toBe("Client");
    expect(sheet.rows.map(row => row.at(-1))).toContain("Ram, Krishna");
  });

  it("adds a Client column to the PDF details table, escaped", () => {
    const html = buildReportHtml({
      title: "T",
      subtitles: [],
      transactions: items,
      netLabel: "Net",
      includeMonthly: false,
      clients: new Map([["a", "<b>Ram</b>"]])
    });
    expect(html).toContain("Client");
    expect(html).toContain("&lt;b&gt;Ram&lt;/b&gt;");
  });

  describe("normal (text) PDF", () => {
    const draw = (clients?: ReadonlyMap<string, string>) => {
      const drawn: { value: string; x: number; align?: string }[] = [];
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
        text: (value, x, _y, align) => void drawn.push({ value, x, align }),
        textWidth: value => value.length * 1.6,
        rect: () => undefined,
        line: () => undefined,
        polygon: () => undefined,
        addPage: () => void (pages += 1),
        pageCount: () => pages,
        goToPage: () => undefined
      };

      drawLedgerReport(createWriter(surface, "ledger"), {
        subtitles: ["Report"],
        transactions: items,
        netLabel: "Net",
        includeMonthly: false,
        clients
      });

      return { drawn, surface };
    };

    it("draws a Client column with names, and a hyphen when there is none", () => {
      const { drawn } = draw(labels);
      const texts = drawn.map(item => item.value);

      expect(texts).toContain("Client");
      expect(texts).toContain("Ram, Krishna");
      // The PDF writer turns an em dash into a plain hyphen.
      expect(texts).toContain("-");
    });

    it("has no Client column when no clients are given", () => {
      const texts = draw().drawn.map(item => item.value);
      expect(texts).not.toContain("Client");
    });

    it("keeps every drawn text inside the page", () => {
      const { drawn, surface } = draw(
        new Map([["a", "A very long client name, Another long client name, Third"]])
      );

      for (const item of drawn) {
        if (item.align === "right" || item.align === "center") continue;
        expect(item.x).toBeGreaterThanOrEqual(0);
        expect(item.x).toBeLessThan(surface.pageWidth);
      }
    });
  });
});
