import { describe, expect, it } from "vitest";
import type { CashDistribution } from "../../types";
import { clientOptions, joinClients, splitClients } from "./clientList";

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
    expect(
      clientOptions([event("1", "2026-11-01"), event("2", "2026-11-02", "  ")])
    ).toEqual([]);
  });

  it("is empty for no events", () => {
    expect(clientOptions([])).toEqual([]);
  });
});

describe("splitClients", () => {
  it("splits on commas, trims and drops repeats", () => {
    expect(splitClients(" Ram 2,  Krishna 1, ram 2,, ")).toEqual(["Ram 2", "Krishna 1"]);
  });

  it("is empty for nothing", () => {
    expect(splitClients(undefined)).toEqual([]);
    expect(splitClients("  ")).toEqual([]);
  });

  it("joins back with a comma and a space", () => {
    expect(joinClients(["Ram", "Krishna"])).toBe("Ram, Krishna");
  });

  it("lists each client of a many-client event on its own", () => {
    // Same event, so same date: they come out A to Z.
    expect(clientOptions([event("1", "2026-12-04", "Ram 2, Krishna 1")])).toEqual([
      "Krishna 1",
      "Ram 2"
    ]);
  });
});
