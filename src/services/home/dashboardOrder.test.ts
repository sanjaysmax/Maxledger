import { describe, expect, it } from "vitest";
import { moveInOrder } from "./dashboardOrder";

const order = ["balance", "recent", "pending"];

describe("moveInOrder", () => {
  it("moves a widget up and down by one place", () => {
    expect(moveInOrder(order, "pending", -1)).toEqual(["balance", "pending", "recent"]);
    expect(moveInOrder(order, "balance", 1)).toEqual(["recent", "balance", "pending"]);
  });

  it("does nothing past either end or for an unknown id", () => {
    expect(moveInOrder(order, "balance", -1)).toBe(order);
    expect(moveInOrder(order, "pending", 1)).toBe(order);
    expect(moveInOrder(order, "missing", 1)).toBe(order);
  });

  it("never changes the list it was given", () => {
    moveInOrder(order, "recent", 1);
    expect(order).toEqual(["balance", "recent", "pending"]);
  });
});
