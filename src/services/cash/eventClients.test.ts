import { describe, expect, it } from "vitest";
import type { CashDistribution } from "../../types";
import {
  countEventsByClient,
  ensureEventClients,
  hideDeletedClients,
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

describe("hideDeletedClients", () => {
  const gone = [stableClientId("Rao")];

  it("takes out a deleted client and keeps the others", () => {
    const [out] = hideDeletedClients([event("1", "Rao, Ram")], gone);
    expect(out.clientName).toBe("Ram");
  });

  it("shows a client that was added again", () => {
    const saved = [{ id: "b", name: "Rao", createdAt: 2, updatedAt: 2 }];
    const [out] = hideDeletedClients([event("1", "Rao")], gone, saved);
    expect(out.clientName).toBe("Rao");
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

describe("events with many clients", () => {
  it("renames one client and keeps the others", () => {
    const out = renameClientOnEvents(
      [event("1", "Ram 2, Krishna 1")],
      "Krishna 1",
      "Krishna",
      9
    );
    expect(out[0].clientName).toBe("Ram 2, Krishna");
  });

  it("counts an event once for each of its clients", () => {
    const counts = countEventsByClient([event("1", "Ram, Krishna"), event("2", "ram")]);
    expect(counts.get("ram")).toBe(2);
    expect(counts.get("krishna")).toBe(1);
  });

  it("lists each client of an event in the client list", () => {
    const list = ensureEventClients({ cashDistributions: [event("1", "Ram, Krishna")] });
    expect(list.map(item => item.name).sort()).toEqual(["Krishna", "Ram"]);
  });
});

describe("pending payments", () => {
  const payment = { clientName: "Ram, Mr. Rao", updatedAt: 1 };

  it("adds the clients on pending payments to the client list", () => {
    const list = ensureEventClients({ pendingPayments: [payment as never] });
    expect(list.map(item => item.name).sort()).toEqual(["Mr. Rao", "Ram"]);
  });

  it("renames a client on pending payments too", () => {
    const [out] = renameClientOnEvents([payment], "Ram", "Ramesh", 9);
    expect(out.clientName).toBe("Ramesh, Mr. Rao");
  });
});

describe("countEventsByClient", () => {
  it("counts events per client", () => {
    const counts = countEventsByClient([
      event("1", "Rao"),
      event("2", "rao"),
      event("3")
    ]);
    expect(counts.get("rao")).toBe(2);
  });
});
