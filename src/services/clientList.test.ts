import { describe, expect, it } from "vitest";
import type { CashDistribution } from "../types";
import { clientOptions, matchingClients } from "./clientList";

const event = (
  id: string,
  date: string,
  clientName?: string,
  updatedAt = 1
): CashDistribution => ({
  id,
  eventName: `Event ${id}`,
  eventAttendedDate: date,
  clientName,
  members: [],
  createdAt: 1,
  updatedAt
});

describe("clientOptions", () => {
  it("lists each client once, most recently used first", () => {
    const events = [
      event("1", "2026-11-01", "Rajesh Sharma"),
      event("2", "2026-12-05", "Mr. Rao"),
      event("3", "2026-12-09", "rajesh sharma  ")
    ];

    expect(clientOptions(events)).toEqual(["rajesh sharma", "Mr. Rao"]);
  });

  it("skips events with no client", () => {
    expect(clientOptions([event("1", "2026-11-01"), event("2", "2026-11-02", "  ")])).toEqual([]);
  });

  it("is empty for no events", () => {
    expect(clientOptions([])).toEqual([]);
  });
});

describe("matchingClients", () => {
  const clients = ["Rajesh Sharma", "Mr. Rao", "Anita"];

  it("shows everything when nothing is typed", () => {
    expect(matchingClients(clients, "  ")).toEqual(clients);
  });

  it("filters by what is typed, ignoring letter case", () => {
    expect(matchingClients(clients, "RA")).toEqual(["Rajesh Sharma", "Mr. Rao"]);
  });

  it("stops at the limit", () => {
    expect(matchingClients(clients, "", 2)).toEqual(["Rajesh Sharma", "Mr. Rao"]);
  });
});
