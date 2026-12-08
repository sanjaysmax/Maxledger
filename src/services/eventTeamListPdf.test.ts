import { describe, expect, it } from "vitest";
import type { CashDistribution } from "../types";
import { drawEventTeamList, drawEventReceipt, createWriter } from "./pdfDocuments";
import type { PdfSurface } from "./pdfSurface";

function fakeSurface() {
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
    text: (value) => void texts.push(value),
    textWidth: (value) => value.length * 1.6,
    rect: () => undefined,
    line: () => undefined,
    addPage: () => void (pages += 1),
    pageCount: () => pages,
    goToPage: () => undefined,
  };

  return { surface, texts };
}

const event: CashDistribution = {
  id: "e1",
  eventName: "Wedding",
  eventAttendedDate: "2026-11-02",
  inTime: "09:00",
  outTime: "18:30",
  location: "Chennai",
  members: [
    { id: "m1", teamMemberId: "t1", memberName: "Asha", allocatedAmount: 1500, payments: [] },
    { id: "m2", teamMemberId: "t2", memberName: "Ravi", allocatedAmount: 2500, payments: [] },
  ],
  createdAt: 1,
  updatedAt: 1,
};

describe("event team list and receipt pdf", () => {
  it("team list has event details and names but no amounts", () => {
    const { surface, texts } = fakeSurface();
    drawEventTeamList(createWriter(surface, "ledger"), event);
    const all = texts.join(" ");
    expect(all).toContain("Wedding");
    expect(all).toContain("Chennai");
    expect(all).toContain("Asha");
    expect(all).toContain("Ravi");
    expect(all).not.toMatch(/1,500|2,500|Allocated|Paid|Pending/);
  });

  it("event receipt still shows amounts", () => {
    const { surface, texts } = fakeSurface();
    drawEventReceipt(createWriter(surface, "ledger"), event);
    expect(texts.join(" ")).toMatch(/1,500/);
  });
});
