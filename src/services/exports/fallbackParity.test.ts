// The HTML fallback (used for Tamil or Hindi text) must show what the text PDF shows.
import { describe, expect, it, vi } from "vitest";
import { buildCashDistributionReportHtml } from "./cashDocuments";
import { buildEventReport, buildEventReportHtml } from "./eventReport";
import { buildReportHtml } from "./report";

vi.mock("../cloud/supabase", () => ({ auth: { currentUser: null } }));

const payment = {
  id: "p1",
  customerName: "குமார்",
  category: "Events",
  expectedAmount: 1000,
  expectedDate: "2099-12-30",
  status: "pending",
  distributionId: "e1",
  receipts: [{ id: "r1", amount: 400, receivedDate: "2026-12-01", method: "UPI" }]
} as never;

const event = (id: string, paid: number) =>
  ({
    id,
    eventName: `Event ${id}`,
    eventAttendedDate: "2026-12-01",
    clientName: "Ravi",
    location: "Adyar",
    category: "Wedding",
    inTime: "09:00",
    outTime: "18:00",
    members: [
      {
        teamMemberId: "m1",
        memberName: "Asha",
        allocatedAmount: 700,
        payments: [{ id: `x${id}`, amount: paid, paidDate: "2026-12-02" }]
      }
    ]
  }) as never;

describe("HTML fallback reports", () => {
  it("names the customer in the ledger's pending payments", () => {
    const html = buildReportHtml({
      title: "Report",
      subtitles: [],
      transactions: [],
      netLabel: "Net",
      includeMonthly: false,
      pendingPayments: [payment]
    });

    expect(html).toContain("Customer / Category");
    expect(html).toContain("குமார்<br>Events");
  });

  it("shows the event's details, outstanding figures and customer receipts", () => {
    const html = buildEventReportHtml(
      buildEventReport(event("e1", 200), [payment], [], "2026-12-25")
    );

    for (const text of [
      "Client (sender): Ravi",
      "Location: Adyar",
      "Time: 9:00 AM to 6:00 PM",
      "Category: Wedding",
      "Total costs",
      "Expected from customers",
      "Assigned to team",
      "Payment completion",
      "40%",
      "Payment history",
      "Received",
      "UPI",
      "Team paid"
    ]) {
      expect(html).toContain(text);
    }
  });

  it("totals each team member across events in the cash report", () => {
    const html = buildCashDistributionReportHtml(
      [event("e1", 200), event("e2", 100)],
      "December"
    );
    const summary = html.slice(html.indexOf("Team member summary"));
    const row = summary.slice(
      summary.indexOf("Asha"),
      summary.indexOf("</tr>", summary.indexOf("Asha"))
    );

    expect(html).toContain("Team member summary");
    // 2 events: allocated 1,400, paid 300, pending 1,100.
    expect(row).toContain(">2<");
    expect(row).toContain("1,400");
    expect(row).toContain("300");
    expect(row).toContain("1,100");
  });

  it("leaves the summary out of a one-event report, as the text PDF does", () => {
    expect(buildCashDistributionReportHtml([event("e1", 200)], "x")).not.toContain(
      "Team member summary"
    );
  });
});
