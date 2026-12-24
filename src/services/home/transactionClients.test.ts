import { describe, expect, it } from "vitest";
import type { CashDistribution, PendingPayment, Transaction } from "../../types";
import { NO_CLIENT } from "../cash/cashExportScope";
import {
  buildClientLookup,
  clientsInEntries,
  matchesClientSelection
} from "./transactionClients";

const tx = (id: string, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  title: id,
  amount: 1,
  category: "x",
  type: "income",
  date: "2026-12-01",
  createdAt: 1,
  updatedAt: 1,
  ...extra
});

const payment = {
  id: "p1",
  clientName: "Ram, Krishna",
  distributionId: "e1"
} as PendingPayment;
const bare = { id: "p2", distributionId: "e1" } as PendingPayment;
const event = { id: "e1", clientName: "Anita" } as CashDistribution;

describe("buildClientLookup", () => {
  const clientsOf = buildClientLookup([payment, bare], [event]);

  it("takes income clients from its pending payment", () => {
    expect(clientsOf(tx("a", { paymentId: "p1" }))).toEqual(["Ram", "Krishna"]);
  });

  it("falls back to the payment's event, then to an expense's event", () => {
    expect(clientsOf(tx("b", { paymentId: "p2" }))).toEqual(["Anita"]);
    expect(clientsOf(tx("c", { type: "expense", distributionId: "e1" }))).toEqual([
      "Anita"
    ]);
  });

  it("is empty for entries with no link", () => {
    expect(clientsOf(tx("d"))).toEqual([]);
  });
});

describe("client choices", () => {
  it("lists each client once, A to Z", () => {
    const clientsOf = buildClientLookup([payment], [event]);
    const items = [tx("a", { paymentId: "p1" }), tx("b", { distributionId: "e1" })];
    expect(clientsInEntries(items, clientsOf)).toEqual(["Anita", "Krishna", "Ram"]);
  });

  it("matches any picked client, or none", () => {
    expect(matchesClientSelection(["Ram", "Krishna"], ["krishna"])).toBe(true);
    expect(matchesClientSelection(["Ram"], ["Anita"])).toBe(false);
    expect(matchesClientSelection([], [NO_CLIENT])).toBe(true);
    expect(matchesClientSelection(["Ram"], [NO_CLIENT])).toBe(false);
  });
});
