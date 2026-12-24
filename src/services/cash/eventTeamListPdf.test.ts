import { describe, expect, it } from "vitest";
import type { CashDistribution } from "../../types";
import {
  drawEventTeamList,
  drawEventReceipt,
  drawTeamListReport,
  createWriter
} from "../exports/pdfDocuments";
import type { PdfSurface } from "../exports/pdfSurface";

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
    text: value => void texts.push(value),
    textWidth: value => value.length * 1.6,
    rect: () => undefined,
    line: () => undefined,
    addPage: () => void (pages += 1),
    pageCount: () => pages,
    goToPage: () => undefined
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
    {
      id: "m1",
      teamMemberId: "t1",
      memberName: "Asha",
      allocatedAmount: 1500,
      payments: []
    },
    {
      id: "m2",
      teamMemberId: "t2",
      memberName: "Ravi",
      allocatedAmount: 2500,
      payments: []
    }
  ],
  createdAt: 1,
  updatedAt: 1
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

  it("team list report groups people under each event with its details", () => {
    const { surface, texts } = fakeSurface();
    const second: CashDistribution = {
      ...event,
      id: "e2",
      eventName: "Reception",
      clientName: "Mr. Rao",
      members: [event.members[0]]
    };
    drawTeamListReport(
      createWriter(surface, "ledger"),
      [second, event],
      "December 2026",
      false
    );
    const all = texts.join(" ");
    expect(all).toContain("Wedding");
    expect(all).toContain("Reception");
    expect(all).toContain("Chennai");
    expect(all).toContain("9:00 AM");
    expect(all).toContain("6:30 PM");
    expect(all).toContain("Mr. Rao");
    expect(all).toContain("Client (sender)");
    expect(all).not.toMatch(/1,500|Allocated|Pending/);
  });

  it("team list report shows amounts under each event when asked", () => {
    const { surface, texts } = fakeSurface();
    drawTeamListReport(createWriter(surface, "ledger"), [event], "All", true);
    expect(texts.join(" ")).toMatch(/Allocated/);
    expect(texts.join(" ")).toMatch(/1,500\.00/);
  });

  it("team list report lists every name once when the team runs in two columns", () => {
    const { surface, texts } = fakeSurface();
    const names = ["Asha", "Ravi", "Meena", "Kumar", "Divya"];
    const big: CashDistribution = {
      ...event,
      members: names.map((name, i) => ({
        id: `m${i}`,
        teamMemberId: `t${i}`,
        memberName: name,
        allocatedAmount: 0,
        payments: []
      }))
    };
    drawTeamListReport(createWriter(surface, "ledger"), [big], "All", false);
    for (const name of names) expect(texts.filter(t => t === name)).toHaveLength(1);
    expect(texts.join(" ")).toContain("Wedding  (5)");
  });
});
