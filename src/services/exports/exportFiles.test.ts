import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PendingPayment, Transaction } from "../../types";
import {
  buildTransactionsCsv,
  exportPendingPaymentsCSV,
  exportTransactionsCSV
} from "./export";
import { pendingPaymentSheets } from "./excel";
import { saveFileToDevice } from "./files";
import { showError, showToast } from "../ui/toast";

// The phone's file system and the toast are the edges of these exports; fake both.
vi.mock("./files", () => ({ saveFileToDevice: vi.fn() }));
vi.mock("../ui/toast", () => ({ showToast: vi.fn(), showError: vi.fn() }));

const transaction: Transaction = {
  id: "a",
  title: "Wedding booking",
  amount: 2500.5,
  category: "Event",
  type: "income",
  date: "2026-03-01",
  createdAt: 1,
  updatedAt: 1
};

const partPaid: PendingPayment = {
  id: "p1",
  customerName: "Ram",
  expectedAmount: 1000,
  expectedDate: "2099-01-01",
  clientName: "Ram",
  location: "Chennai",
  inTime: "18:30",
  status: "partially_paid",
  receipts: [{ id: "r1", amount: 400, receivedDate: "2026-03-02", method: "Cash" }],
  createdAt: 1,
  updatedAt: 1
};

const expectedPendingCsv = [
  "\uFEFF",
  "Customer,Category,Expected Amount,Received,Remaining,Expected Date,Event Attended Date,",
  "Location,Client (Sender),In Time,Out Time,Status,Notes\r\n",
  "Ram,Pending payment,1000.00,400.00,600.00,2099-01-01,,Chennai,Ram,6:30 PM,,",
  "Partially paid,\r\n"
].join("");

beforeEach(() => {
  vi.mocked(saveFileToDevice).mockReset();
  vi.mocked(showToast).mockReset();
  vi.mocked(showError).mockReset();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("exportTransactionsCSV", () => {
  it("tells the person there is nothing to export and saves no file", async () => {
    await exportTransactionsCSV([]);

    expect(showToast).toHaveBeenCalledWith("No transactions available to export.");
    expect(saveFileToDevice).not.toHaveBeenCalled();
  });

  it("saves one dated CSV file with the transactions in it", async () => {
    await exportTransactionsCSV([transaction]);

    expect(saveFileToDevice).toHaveBeenCalledTimes(1);

    const [fileName, payload, mime] = vi.mocked(saveFileToDevice).mock.calls[0];

    expect(fileName).toMatch(/^Transactions-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(mime).toBe("text/csv;charset=utf-8");
    expect(payload.text?.startsWith("\uFEFFTransactions\r\n")).toBe(true);
    expect(payload.text).toContain("\r\n\r\nDate,Title,Type,");
    expect(payload.text?.endsWith(buildTransactionsCsv([transaction]).slice(1))).toBe(
      true
    );
    expect(payload.text).toContain("Wedding booking");
    expect(payload.text).toContain("2500.50");
  });

  it("shows an error and does not crash when saving fails", async () => {
    vi.mocked(saveFileToDevice).mockRejectedValueOnce(new Error("disk full"));

    await expect(exportTransactionsCSV([transaction])).resolves.toBeUndefined();

    expect(showError).toHaveBeenCalledWith("Unable to export CSV. Please try again.");
  });
});

describe("cancelled payments", () => {
  const cancelled: PendingPayment = { ...partPaid, status: "cancelled" };

  it("show nothing remaining in the CSV", async () => {
    await exportPendingPaymentsCSV([cancelled]);

    const [, payload] = vi.mocked(saveFileToDevice).mock.calls[0];

    expect(payload.text).toContain("1000.00,400.00,0.00,");
  });

  it("show nothing remaining in Excel", () => {
    const [sheet] = pendingPaymentSheets([cancelled]);

    expect(sheet.rows[0].slice(2, 5)).toEqual([1000, 400, 0]);
  });
});

describe("exportPendingPaymentsCSV", () => {
  it("tells the person there is nothing to export and saves no file", async () => {
    await exportPendingPaymentsCSV([]);

    expect(showToast).toHaveBeenCalledWith("No pending payments available to export.");
    expect(saveFileToDevice).not.toHaveBeenCalled();
  });

  it("writes received, remaining and status for a part-paid payment", async () => {
    await exportPendingPaymentsCSV([partPaid]);

    expect(saveFileToDevice).toHaveBeenCalledTimes(1);

    const [fileName, payload, mime] = vi.mocked(saveFileToDevice).mock.calls[0];

    expect(fileName).toMatch(/^Pending-Payments-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(mime).toBe("text/csv;charset=utf-8");
    expect(payload.text?.startsWith("\uFEFFPending Payments\r\n")).toBe(true);
    expect(payload.text?.endsWith(expectedPendingCsv.slice(1))).toBe(true);
  });

  it("shows an error and does not crash when saving fails", async () => {
    vi.mocked(saveFileToDevice).mockRejectedValueOnce(new Error("disk full"));

    await expect(exportPendingPaymentsCSV([partPaid])).resolves.toBeUndefined();

    expect(showError).toHaveBeenCalledWith("Unable to export CSV. Please try again.");
  });
});

describe("customer name in pending exports", () => {
  // The customer and the sender can be different people, so each has its own column.
  const named: PendingPayment = { ...partPaid, customerName: "  Priya  " };

  it("is the first column of the payments and receipts sheets", () => {
    const [payments, receipts] = pendingPaymentSheets([named]);

    expect(payments.headers[0]).toBe("Customer");
    expect(payments.rows[0][0]).toBe("Priya");
    expect(receipts.headers[0]).toBe("Customer");
    expect(receipts.rows[0]).toEqual([
      "Priya",
      "Pending payment",
      "2026-03-02",
      400,
      "Cash",
      ""
    ]);
    expect(receipts.moneyColumns).toEqual([3]);
    expect(receipts.dateColumns).toEqual([2]);
  });

  it("is left empty when the payment has none", () => {
    const [payments] = pendingPaymentSheets([{ ...partPaid, customerName: "" }]);

    expect(payments.rows[0][0]).toBe("");
  });

  it("is written to the CSV", async () => {
    await exportPendingPaymentsCSV([named]);

    const [, payload] = vi.mocked(saveFileToDevice).mock.calls[0];

    expect(payload.text).toContain("\r\nPriya,Pending payment,1000.00,");
  });
});
