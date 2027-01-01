import { describe, expect, it } from "vitest";
import { PRIVACY } from "./legalContent";

describe("in-app privacy policy", () => {
  it("says the app lock does not encrypt the ledger on the phone", () => {
    const text = PRIVACY.sections.flatMap(section => section.body).join(" ");

    expect(text).toContain("does not encrypt the ledger stored on your phone");
  });
});
