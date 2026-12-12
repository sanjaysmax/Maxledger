import { describe, expect, it } from "vitest";
import type { CashDistribution } from "../types";
import {
  countEventsByClient,
  ensureEventClients,
  renameClientOnEvents,
  stableClientId
} from "./eventClients";

const event = (id: string, clientName?: string): CashDistribution => ({
  id,
  eventName: `Event ${id}`,
  eventAttendedDate: "2026-12-01",
  clientName,
  members: [],
  createdAt: 1,
  updatedAt: 1
});

describe("ensureEventClients", () => {
  it("adds clients already used on events, once each", () => {
    const list = ensureEventClients({
      cashDistributions: [event("1", "Thejas Anna"), event("2", " thejas  anna ")]
    });
    expect(list.map(item => item.name)).toEqual(["Thejas Anna"]);
  });

  it("keeps saved clients with no event", () => {
    const saved = { id: "a", name: "Rao", createdAt: 1, updatedAt: 1 };
    expect(ensureEventClients({ eventClients: [saved] })).toEqual([saved]);
  });

  it("does not bring back a deleted client", () => {
    const list = ensureEventClients({
      cashDistributions: [event("1", "Rao")],
      deletedTransactionIds: [stableClientId("Rao")]
    });
    expect(list).toEqual([]);
  });
});

describe("renameClientOnEvents", () => {
  it("renames only matching events, ignoring letter case", () => {
    const out = renameClientOnEvents(
      [event("1", "rao"), event("2", "Anita"), event("3")],
      "Rao",
      "Mr. Rao",
      9
    );
    expect(out.map(item => item.clientName)).toEqual(["Mr. Rao", "Anita", undefined]);
    expect(out[0].updatedAt).toBe(9);
    expect(out[1].updatedAt).toBe(1);
  });
});

describe("countEventsByClient", () => {
  it("counts events per client", () => {
    const counts = countEventsByClient([event("1", "Rao"), event("2", "rao"), event("3")]);
    expect(counts.get("rao")).toBe(2);
  });
});
