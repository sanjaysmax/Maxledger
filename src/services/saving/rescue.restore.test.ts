import { describe, expect, it, vi } from "vitest";

const device = vi.hoisted(() => ({ raw: "", file: "" }));

vi.mock("./storage", () => ({ readRawLocalData: async () => device.raw }));
vi.mock("../exports/files", () => ({
  saveFileToDevice: async (_name: string, body: { text: string }) => {
    device.file = body.text;
  }
}));

import { encodeLedger } from "../data/ledgerFormat";
import { readBackup } from "../data/restore";
import { saveRescueCopy } from "./rescue";

const ledger = {
  transactions: [
    {
      id: "t",
      title: "Hall",
      amount: 125.5,
      category: "Food",
      type: "expense",
      date: "2026-12-01",
      createdAt: 1,
      updatedAt: 1
    }
  ],
  pendingPayments: [],
  categories: [],
  accounts: [],
  cashDistributions: [
    {
      id: "e",
      eventName: "Wedding",
      eventAttendedDate: "2026-12-01",
      createdAt: 1,
      updatedAt: 1,
      members: [
        {
          id: "m",
          teamMemberId: "tm",
          memberName: "A",
          allocatedAmount: 1000.25,
          payments: [{ id: "p", amount: 400.75, paidDate: "2026-12-02", createdAt: 1 }]
        }
      ]
    }
  ]
};

/** Saves a rescue copy of what is stored, then reads it as a restore would. */
async function rescueAndRead(stored: unknown) {
  device.raw = JSON.stringify(stored);
  await saveRescueCopy();

  return readBackup(new File([device.file], "rescue.json"));
}

function amounts({ data }: Awaited<ReturnType<typeof readBackup>>) {
  const member = data.cashDistributions?.[0].members[0];

  return [
    data.transactions[0].amount,
    member?.allocatedAmount,
    member?.payments[0].amount
  ];
}

describe("restoring a rescue copy", () => {
  it("keeps the amounts of a ledger stored in paise", async () => {
    const result = await rescueAndRead(encodeLedger(ledger));

    expect(amounts(result)).toEqual([125.5, 1000.25, 400.75]);
  });

  it("keeps the amounts of an old ledger stored in rupees", async () => {
    const result = await rescueAndRead(ledger);

    expect(amounts(result)).toEqual([125.5, 1000.25, 400.75]);
  });

  it("refuses a ledger from a newer data format", async () => {
    await expect(rescueAndRead({ ...ledger, dataVersion: 3 })).rejects.toThrow(
      /newer version/
    );
  });
});
