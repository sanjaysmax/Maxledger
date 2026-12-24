import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Category } from "../../types";
import {
  checkTransactionField,
  fieldNameOf,
  isTransactionFieldName
} from "./transactionFieldCheck";

// The tests run in Node, so the form controls are small fakes.
class FakeInput {
  constructor(
    public name: string,
    public value: string,
    public disabled = false
  ) {}
}

class FakeSelect extends FakeInput {}
class FakeTextArea extends FakeInput {}

function formWith(...controls: FakeInput[]): HTMLFormElement {
  return {
    elements: {
      namedItem: (name: string) => controls.find(control => control.name === name) ?? null
    }
  } as unknown as HTMLFormElement;
}

function category(name: string, type: "income" | "expense"): Category {
  return { id: name, name, type, color: "#000", icon: "x" };
}

const context = {
  categories: [category("Food", "expense"), category("Salary", "income")],
  formType: "expense" as const
};

beforeEach(() => {
  vi.stubGlobal("HTMLInputElement", FakeInput);
  vi.stubGlobal("HTMLSelectElement", FakeSelect);
  vi.stubGlobal("HTMLTextAreaElement", FakeTextArea);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("checkTransactionField", () => {
  it("accepts a good amount and rejects zero or text", () => {
    const good = formWith(new FakeInput("amount", "250.50"));
    const zero = formWith(new FakeInput("amount", "0"));
    const text = formWith(new FakeInput("amount", "1e3"));

    expect(checkTransactionField("amount", good, context)).toBe("");
    expect(checkTransactionField("amount", zero, context)).not.toBe("");
    expect(checkTransactionField("amount", text, context)).not.toBe("");
  });

  it("asks for a title", () => {
    expect(
      checkTransactionField("title", formWith(new FakeInput("title", "   ")), context)
    ).not.toBe("");
    expect(
      checkTransactionField("title", formWith(new FakeInput("title", "Lunch")), context)
    ).toBe("");
  });

  it("accepts a category of the chosen type only", () => {
    const food = formWith(new FakeSelect("category", "Food"));
    const salary = formWith(new FakeSelect("category", "Salary"));
    const empty = formWith(new FakeSelect("category", ""));

    expect(checkTransactionField("category", food, context)).toBe("");
    expect(checkTransactionField("category", salary, context)).not.toBe("");
    expect(checkTransactionField("category", empty, context)).not.toBe("");
  });

  it("keeps the category an edited entry already has, even if it was removed", () => {
    const old = formWith(new FakeSelect("category", "Old name"));

    expect(checkTransactionField("category", old, context)).not.toBe("");
    expect(
      checkTransactionField("category", old, { ...context, editingCategory: "Old name" })
    ).toBe("");
  });

  it("checks the date, and the optional date only when it is filled", () => {
    expect(
      checkTransactionField("date", formWith(new FakeInput("date", "")), context)
    ).not.toBe("");
    expect(
      checkTransactionField(
        "date",
        formWith(new FakeInput("date", "2026-12-05")),
        context
      )
    ).toBe("");
    expect(
      checkTransactionField(
        "eventAttendedDate",
        formWith(new FakeInput("eventAttendedDate", "")),
        context
      )
    ).toBe("");
    expect(
      checkTransactionField(
        "eventAttendedDate",
        formWith(new FakeInput("eventAttendedDate", "2026-13-45")),
        context
      )
    ).not.toBe("");
  });

  it("never checks a locked (disabled) field or a missing field", () => {
    const locked = formWith(new FakeInput("amount", "0", true));

    expect(checkTransactionField("amount", locked, context)).toBe("");
    expect(checkTransactionField("amount", formWith(), context)).toBe("");
  });
});

describe("isTransactionFieldName", () => {
  it("knows the sheet's fields only", () => {
    expect(isTransactionFieldName("amount")).toBe(true);
    expect(isTransactionFieldName("eventAttendedDate")).toBe(true);
    expect(isTransactionFieldName("notes")).toBe(false);
    expect(isTransactionFieldName("")).toBe(false);
  });
});

describe("fieldNameOf", () => {
  it("reads the name of inputs, selects and text areas, and nothing else", () => {
    expect(fieldNameOf(new FakeInput("amount", "") as unknown as EventTarget)).toBe(
      "amount"
    );
    expect(fieldNameOf(new FakeSelect("category", "") as unknown as EventTarget)).toBe(
      "category"
    );
    expect(fieldNameOf(new FakeTextArea("note", "") as unknown as EventTarget)).toBe(
      "note"
    );
    expect(fieldNameOf({} as EventTarget)).toBe("");
  });
});
