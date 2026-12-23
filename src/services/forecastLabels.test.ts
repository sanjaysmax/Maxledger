import { describe, expect, it } from "vitest";
import { compact } from "./forecastLabels";

describe("compact", () => {
  it("shortens large amounts the Indian way and keeps the sign", () => {
    expect([950, 4_000, -250_000, 12_000_000].map(compact)).toEqual([
      "950",
      "4k",
      "-2.5L",
      "1.2Cr"
    ]);
  });
});
