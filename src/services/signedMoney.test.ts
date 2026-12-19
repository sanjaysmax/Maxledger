import { describe, expect, it } from "vitest";
import { money } from "./format";
import { signedMoney } from "./signedMoney";

const hidden = () => "₹••••••";

describe("signedMoney", () => {
  it("puts the minus before the rupee sign", () => {
    expect(signedMoney(money, -1200)).toBe("−₹1,200");
    expect(signedMoney(money, -0.5)).toBe("−₹0.5");
  });

  it("leaves positive amounts and zero as they are", () => {
    expect(signedMoney(money, 1200)).toBe("₹1,200");
    expect(signedMoney(money, 0)).toBe("₹0");
  });

  it("never shows a sign while the balance is hidden", () => {
    expect(signedMoney(hidden, -1200)).toBe("₹••••••");
  });
});
