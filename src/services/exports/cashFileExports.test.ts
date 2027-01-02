// MAX-AUDIT-113: adding up a CSV column must give the real total.
import { describe, expect, it, vi } from "vitest";
import type { CashDistribution } from "../../types";
import { exportCSV } from "./cashFileExports";

const save = vi.hoisted(() => vi.fn());
vi.mock("./files", () => ({ saveFileToDevice: save }));

const paid = (id: string, amount: number) => ({
  id,
  amount,
  paidDate: "2026-12-01",
  createdAt: 1
});

const event: CashDistribution = {
  id: "e1",
  eventName: "Wedding",
  eventAttendedDate: "2026-12-01",
  createdAt: 1,
  updatedAt: 1,
  members: [
    {
      id: "m1",
      teamMemberId: "a",
      memberName: "Asha",
      allocatedAmount: 9000,
      payments: [paid("p1", 1000), paid("p2", 2000), paid("p3", 3000)]
    }
  ]
};

describe("cash distribution CSV", () => {
  it("writes a member's totals once, and every payment", async () => {
    await exportCSV([event]);

    const text: string = save.mock.calls[0][1].text;
    const rows = text
      .split("\n")
      .filter(line => line.includes('"Asha"'))
      .map(line => line.split(",").map(cell => cell.replace(/"/g, "")));
    // Allocated, Paid, Pending, Payment Amount
    const column = (i: number) => rows.map(row => row[i]);

    expect(column(8)).toEqual(["9000", "", ""]);
    expect(column(9)).toEqual(["6000", "", ""]);
    expect(column(10)).toEqual(["3000", "", ""]);
    expect(column(12)).toEqual(["1000", "2000", "3000"]);
  });
});
