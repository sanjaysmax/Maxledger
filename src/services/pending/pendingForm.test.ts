import { describe, expect, it } from "vitest";
import type { PendingPayment } from "../../types";
import {
  editChangesFromFields,
  isFormError,
  newPaymentFromFields,
  readPendingFields,
  receiptFromForm,
  type PendingFields
} from "./pendingForm";

function formOf(values: Record<string, string>): FormData {
  const form = new FormData();
  Object.entries(values).forEach(([key, value]) => form.set(key, value));
  return form;
}

function fields(overrides: Partial<PendingFields> = {}): PendingFields {
  return {
    customerName: "Asha",
    expectedAmount: 1000,
    expectedDate: "2026-12-20",
    eventAttendedDate: "",
    clientName: "",
    location: "",
    inTime: "",
    outTime: "",
    notes: "",
    category: "Event",
    ...overrides
  };
}

const pickCategory = (name: string) => name || "Pending payment";

function open(overrides: Partial<PendingPayment> = {}): PendingPayment {
  return {
    id: "p1",
    customerName: "Asha",
    expectedAmount: 1000,
    expectedDate: "2026-12-20",
    status: "pending",
    receipts: [],
    notes: "",
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  };
}

describe("readPendingFields", () => {
  it("trims text and parses the amount", () => {
    const result = readPendingFields(
      formOf({ customerName: "  Asha  ", expectedAmount: "1500.456", notes: " hi " })
    );
    expect(result.customerName).toBe("Asha");
    expect(result.expectedAmount).toBe(1500.46);
    expect(result.notes).toBe("hi");
  });

  it("gives an empty amount as null and missing fields as empty text", () => {
    const result = readPendingFields(formOf({ expectedAmount: "" }));
    expect(result.expectedAmount).toBeNull();
    expect(result.location).toBe("");
  });
});

describe("newPaymentFromFields", () => {
  const context = { pickCategory, id: "id-1", now: 99 };

  it("builds a pending payment with no receipts", () => {
    const result = newPaymentFromFields(fields({ location: "Chennai" }), context);
    if (isFormError(result)) throw new Error("expected a payment");
    expect(result.payment).toMatchObject({
      id: "id-1",
      status: "pending",
      receipts: [],
      location: "Chennai",
      createdAt: 99,
      updatedAt: 99,
      category: "Event"
    });
    expect(result.payment.clientName).toBeUndefined();
  });

  it("needs a name and an amount above 0", () => {
    expect(newPaymentFromFields(fields({ customerName: "" }), context)).toEqual({
      error: "Enter a name."
    });
    expect(newPaymentFromFields(fields({ expectedAmount: null }), context)).toEqual({
      error: "Enter an amount above 0."
    });
  });

  it("rejects impossible dates", () => {
    expect(newPaymentFromFields(fields({ expectedDate: "2026-02-30" }), context)).toEqual(
      {
        error: "Enter valid dates."
      }
    );
    expect(newPaymentFromFields(fields({ eventAttendedDate: "nope" }), context)).toEqual({
      error: "Enter valid dates."
    });
  });
});

describe("editChangesFromFields", () => {
  it("turns an empty amount into 0 so the edit check can reject it", () => {
    expect(editChangesFromFields(fields({ expectedAmount: null })).expectedAmount).toBe(
      0
    );
  });

  it("trims the category", () => {
    expect(editChangesFromFields(fields({ category: " Event " })).category).toBe("Event");
  });
});

describe("receiptFromForm", () => {
  const context = {
    pickCategory,
    id: "r1",
    today: "2026-12-19",
    formatMoney: (amount: number) => `₹${amount}`
  };

  const received = (values: Record<string, string>) =>
    receiptFromForm(
      formOf({ method: "UPI", receivedDate: "2026-12-19", ...values }),
      open(),
      context
    );

  it("records a valid receipt", () => {
    const result = received({ amount: "400" });
    if (isFormError(result)) throw new Error("expected a receipt");
    expect(result.receipt).toEqual({
      id: "r1",
      amount: 400,
      method: "UPI",
      receivedDate: "2026-12-19",
      notes: ""
    });
  });

  it("refuses an empty amount and an amount above what is still due", () => {
    expect(received({ amount: "" })).toEqual({ error: "Enter an amount above 0." });
    expect(received({ amount: "1000.01" })).toEqual({
      error: "Only ₹1000 is still due."
    });
  });

  it("accepts exactly the remaining amount", () => {
    expect(isFormError(received({ amount: "1000" }))).toBe(false);
  });

  it("refuses future or invalid dates", () => {
    const message = {
      error: "Choose the date you received it. It cannot be in the future."
    };
    expect(received({ amount: "100", receivedDate: "2026-12-20" })).toEqual(message);
    expect(received({ amount: "100", receivedDate: "" })).toEqual(message);
  });

  it("defaults the method to Other", () => {
    const result = receiptFromForm(
      formOf({ amount: "100", receivedDate: "2026-12-19" }),
      open(),
      context
    );
    if (isFormError(result)) throw new Error("expected a receipt");
    expect(result.receipt.method).toBe("Other");
  });
});
