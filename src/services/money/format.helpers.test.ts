import { describe, expect, it } from "vitest";
import { moneyFromPaise, plural, moneyWithSign } from "./format";
import { makeId } from "../data/ids";

describe("shared helpers", () => {
  it("shows paise as rupees", () => {
    expect(moneyFromPaise(125050)).toBe("₹1,250.5");
  });

  it("puts the minus sign before the rupee sign", () => {
    expect(moneyWithSign(-1250)).toBe("-₹1,250");
    expect(moneyWithSign(1250)).toBe("₹1,250");
    expect(moneyWithSign(0)).toBe("₹0");
  });

  it("counts with the right word", () => {
    expect(plural(1, "day")).toBe("1 day");
    expect(plural(0, "day")).toBe("0 days");
    expect(plural(2, "entry", "entries")).toBe("2 entries");
  });

  it("makes a new id each time", () => {
    expect(makeId()).not.toBe(makeId());
    expect(makeId()).toMatch(/^[0-9a-f-]{36}$/);
  });
});
