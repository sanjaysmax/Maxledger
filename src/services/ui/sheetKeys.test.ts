import { afterEach, describe, expect, it, vi } from "vitest";
import { trapTab } from "./sheetKeys";

function control() {
  return { focus: vi.fn() };
}

function setup(active: "first" | "middle" | "last" | "form" | "outside") {
  const first = control();
  const middle = control();
  const last = control();
  const form = { querySelectorAll: vi.fn(() => [first, middle, last]) };
  const map = { first, middle, last, form, outside: {} };

  vi.stubGlobal("document", { activeElement: map[active] });

  return { first, middle, last, form: form as unknown as HTMLFormElement };
}

function press(shiftKey: boolean) {
  return { shiftKey, preventDefault: vi.fn() };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("trapTab", () => {
  it("wraps Tab from the last control to the first", () => {
    const { first, form } = setup("last");
    const event = press(false);

    trapTab(event, form);

    expect(event.preventDefault).toHaveBeenCalled();
    expect(first.focus).toHaveBeenCalled();
  });

  it("wraps Shift+Tab from the first control (or the form) to the last", () => {
    for (const active of ["first", "form"] as const) {
      const { last, form } = setup(active);
      const event = press(true);

      trapTab(event, form);

      expect(event.preventDefault).toHaveBeenCalled();
      expect(last.focus).toHaveBeenCalled();
    }
  });

  it("leaves Tab alone in the middle of the sheet", () => {
    const { first, last, form } = setup("middle");
    const forward = press(false);
    const back = press(true);

    trapTab(forward, form);
    trapTab(back, form);

    expect(forward.preventDefault).not.toHaveBeenCalled();
    expect(back.preventDefault).not.toHaveBeenCalled();
    expect(first.focus).not.toHaveBeenCalled();
    expect(last.focus).not.toHaveBeenCalled();
  });

  it("does nothing when the sheet has no focusable control", () => {
    vi.stubGlobal("document", { activeElement: null });
    const form = { querySelectorAll: () => [] } as unknown as HTMLFormElement;
    const event = press(false);

    trapTab(event, form);

    expect(event.preventDefault).not.toHaveBeenCalled();
  });
});
