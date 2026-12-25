// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { PendingPayment } from "../../types";
import { money } from "../money/format";
import { buildPendingReportHtml } from "./pendingReport";

const payment = (id: string, status: string, received: number) =>
  ({
    id,
    status,
    category: "Work",
    expectedAmount: 1000,
    expectedDate: "2026-06-10",
    receipts: [
      { id: `r-${id}`, amount: received, receivedDate: "2026-06-01", method: "Cash" }
    ]
  }) as PendingPayment;

describe("pending report built as an image PDF", () => {
  it("leaves cancelled payments out of the Received total", () => {
    const html = buildPendingReportHtml({
      payments: [payment("a", "pending", 300), payment("b", "cancelled", 400)],
      label: "All"
    });
    const page = new DOMParser().parseFromString(html, "text/html");
    const label = [...page.querySelectorAll("*")].find(
      node => node.children.length === 0 && node.textContent?.trim() === "Received"
    );
    const card = label?.parentElement?.textContent ?? "";

    expect(card).toContain("300");
    expect(card).not.toContain("700");
  });

  it("shows nothing remaining on a cancelled payment", () => {
    const html = buildPendingReportHtml({
      payments: [payment("b", "cancelled", 400)],
      label: "All"
    });
    const page = new DOMParser().parseFromString(html, "text/html");
    const cells = [...page.querySelector("tbody tr")!.querySelectorAll("td")];

    expect(cells[5].textContent?.trim()).toBe(money(0));
  });
});
