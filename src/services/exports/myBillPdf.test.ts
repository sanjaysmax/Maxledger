import { describe, expect, it } from "vitest";
import type { BillDraft } from "../cash/myBills";
import { createWriter } from "./pdfDocuments";
import type { PdfSurface } from "./pdfSurface";
import { buildMyBillHtml, drawMyBill, drawMyBills } from "./myBillPdf";
import type { PendingPayment } from "../../types";

function draw(draft: BillDraft | null, pending: PendingPayment[] = []) {
  const texts: string[] = [];
  let pages = 1;
  const nothing = () => undefined;
  const surface: PdfSurface = {
    pageWidth: 210,
    pageHeight: 297,
    setFont: nothing,
    setFontSize: nothing,
    setTextColor: nothing,
    setFillColor: nothing,
    setDrawColor: nothing,
    setLineWidth: nothing,
    text: value => void texts.push(value),
    textWidth: value => value.length * 1.6,
    rect: nothing,
    line: nothing,
    addPage: () => void (pages += 1),
    pageCount: () => pages,
    goToPage: nothing
  };

  const writer = createWriter(surface, "ledger");
  if (draft && pending.length === 0) drawMyBill(writer, draft);
  else drawMyBills(writer, draft ? [draft] : [], pending);
  return { texts, pages, all: texts.join("\n") };
}

const draft = (over: Partial<BillDraft> = {}): BillDraft => ({
  clientName: "Asha Events",
  eventName: "Wedding",
  location: "Chennai",
  date: "2026-12-01",
  inTime: "09:00",
  outTime: "18:00",
  myAmount: "100.10",
  note: "",
  members: [{ id: "m1", name: "Ravi", amount: "200.20" }],
  ...over
});

describe("My Bill PDF", () => {
  it("prints the sections in order, with my payment first", () => {
    const { all } = draw(draft());
    const order = [
      "Client Name",
      "Date",
      "Event Name",
      "Location",
      "Timing",
      "Team Members and Individual Payments",
      "My payment",
      "Ravi",
      "Total Bill"
    ].map(text => all.indexOf(text));

    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(all).toContain("300.3");
  });

  it("packs the picked bills and pending payments onto one page", () => {
    const payment = (id: string, expectedAmount: number): PendingPayment => ({
      id,
      customerName: `Show ${id}`,
      clientName: "Vijay",
      expectedAmount,
      expectedDate: "2026-12-25",
      location: "Chennai",
      inTime: "15:00",
      status: "pending",
      receipts: [],
      createdAt: 1,
      updatedAt: 1
    });
    const { all, pages } = draw(draft(), [payment("A", 500), payment("B", 400)]);
    const order = [
      "My Bills",
      "Wedding",
      "My payment",
      "Ravi",
      "Total due",
      "Show A",
      "Show B"
    ].map(text => all.indexOf(text));

    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(pages).toBe(1);
    expect(all).toContain("900");
    expect(all).not.toContain("Paid");
  });

  it("keeps a team of seven on one page", () => {
    const members = Array.from({ length: 7 }, (_, i) => ({
      id: `m${i}`,
      name: `Person ${i}`,
      amount: "1"
    }));

    expect(draw(draft({ members })).pages).toBe(1);
  });

  it("continues a long team onto a new page without losing anyone", () => {
    const members = Array.from({ length: 80 }, (_, i) => ({
      id: `m${i}`,
      name: `Person ${i}`,
      amount: "1"
    }));
    const { pages, all } = draw(draft({ members }));

    expect(pages).toBeGreaterThan(1);
    expect(all).toContain("Person 79");
  });

  it("prints a note only when one is typed", () => {
    expect(draw(draft()).all).not.toContain("Note:");
    expect(draw(draft({ note: "Travel extra" })).all).toContain("Note: Travel extra");
    expect(buildMyBillHtml(draft({ note: "<i>\nok" }))).toContain("&lt;i&gt;<br />ok");
  });

  it("wraps a long name", () => {
    const { texts } = draw(draft({ clientName: "Very long client ".repeat(12) }));

    expect(texts.filter(text => text.includes("long client")).length).toBeGreaterThan(1);
  });

  it("shows a dash for blank fields", () => {
    const { texts } = draw(
      draft({ location: "", date: "", inTime: "", outTime: "", myAmount: "" })
    );

    expect(texts.filter(text => text === "—" || text === "-")).toHaveLength(4);
  });

  it("escapes typed text in the image fallback", () => {
    expect(buildMyBillHtml(draft({ clientName: "<b>x</b>" }))).toContain("&lt;b&gt;x");
  });
});
